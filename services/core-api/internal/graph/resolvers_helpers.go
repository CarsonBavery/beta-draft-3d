package graph

import (
	"context"

	"github.com/betadraft3d/core-api/internal/graph/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Helpers live here, not in schema.resolvers.go: gqlgen regeneration comments out
// any non-resolver code it finds in that file.

// querier is satisfied by both *pgxpool.Pool and pgx.Tx.
type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

type scanner interface {
	Scan(...any) error
}

// ── routes ───────────────────────────────────────────────────────────────────

const routeColumns = `id::text, gym_id::text, wall_id::text, setter_id::text, name, grade, status, created_at::text`

func scanRoute(rt *model.Route, row scanner) error {
	return row.Scan(&rt.ID, &rt.GymID, &rt.WallID, &rt.SetterID, &rt.Name, &rt.Grade, &rt.Status, &rt.CreatedAt)
}

// ── walls ────────────────────────────────────────────────────────────────────

func wallsForGym(ctx context.Context, db *pgxpool.Pool, gymID string) ([]*model.Wall, error) {
	rows, err := db.Query(ctx,
		`SELECT id::text, gym_id::text, name, mesh_url,
		        (SELECT COUNT(*) FROM routes WHERE wall_id = walls.id AND status = 'active')::int AS route_count
		   FROM walls WHERE gym_id = $1 ORDER BY name`, gymID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []*model.Wall
	for rows.Next() {
		w := &model.Wall{}
		if err := rows.Scan(&w.ID, &w.GymID, &w.Name, &w.MeshURL, &w.RouteCount); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

// ── hold designs + inventory ─────────────────────────────────────────────────

// designColumns expects hold_designs aliased as d.
const designColumns = `d.id::text, d.name, d.kind, d.size, d.model_url`

func scanDesignInto(d *model.HoldDesign, kind *string) []any {
	return []any{&d.ID, &d.Name, kind, &d.Size, &d.ModelURL}
}

// onWallSQL counts placed holds of inventory row i that are on a non-archived route.
const onWallSQL = `(SELECT COUNT(*) FROM placed_holds ph JOIN routes r ON r.id = ph.route_id
                     WHERE ph.inventory_id = i.id AND r.status <> 'archived')::int`

const inventorySelect = `SELECT i.id::text, i.gym_id::text, i.color, i.color_name, i.quantity, ` + onWallSQL + `, ` + designColumns + `
                           FROM hold_inventory i JOIN hold_designs d ON d.id = i.design_id`

func scanInventory(row scanner) (*model.InventoryItem, error) {
	it := &model.InventoryItem{Design: &model.HoldDesign{}}
	var kind string
	dest := append([]any{&it.ID, &it.GymID, &it.Color, &it.ColorName, &it.Quantity, &it.OnWall},
		scanDesignInto(it.Design, &kind)...)
	if err := row.Scan(dest...); err != nil {
		return nil, err
	}
	it.Design.Kind = model.HoldKind(kind)
	it.Available = it.Quantity - it.OnWall
	return it, nil
}

// ── placed holds ─────────────────────────────────────────────────────────────

const holdSelect = `SELECT ph.id::text, ph.route_id::text, ph.inventory_id::text, i.color, i.color_name,
                           ph.x, ph.y, ph.z, ph.nx, ph.ny, ph.nz, ph.rotation, ` + designColumns + `
                      FROM placed_holds ph
                      JOIN hold_inventory i ON i.id = ph.inventory_id
                      JOIN hold_designs   d ON d.id = i.design_id`

func scanHold(row scanner) (*model.Hold, error) {
	h := &model.Hold{Design: &model.HoldDesign{}, Position: &model.Vector3d{}, Normal: &model.Vector3d{}}
	var kind string
	dest := append([]any{&h.ID, &h.RouteID, &h.InventoryItemID, &h.Color, &h.ColorName,
		&h.Position.X, &h.Position.Y, &h.Position.Z, &h.Normal.X, &h.Normal.Y, &h.Normal.Z, &h.Rotation},
		scanDesignInto(h.Design, &kind)...)
	if err := row.Scan(dest...); err != nil {
		return nil, err
	}
	h.Design.Kind = model.HoldKind(kind)
	return h, nil
}

func holdByID(ctx context.Context, q querier, id string) (*model.Hold, error) {
	return scanHold(q.QueryRow(ctx, holdSelect+` WHERE ph.id = $1`, id))
}

func holdsForRoute(ctx context.Context, q querier, routeID string) ([]*model.Hold, error) {
	rows, err := q.Query(ctx, holdSelect+` WHERE ph.route_id = $1 ORDER BY ph.created_at`, routeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []*model.Hold{}
	for rows.Next() {
		h, err := scanHold(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}
