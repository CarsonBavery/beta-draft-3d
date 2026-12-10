package graph

import (
	"context"

	"github.com/betadraft3d/core-api/internal/graph/model"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Helpers live here, not in schema.resolvers.go: gqlgen regeneration comments out
// any non-resolver code it finds in that file.

const routeColumns = `id::text, gym_id::text, wall_id::text, setter_id::text, name, grade, status, created_at::text`

func scanRoute(rt *model.Route, row interface {
	Scan(...any) error
}) error {
	return row.Scan(&rt.ID, &rt.GymID, &rt.WallID, &rt.SetterID, &rt.Name, &rt.Grade, &rt.Status, &rt.CreatedAt)
}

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

func holdsForRoute(ctx context.Context, db *pgxpool.Pool, routeID string) ([]*model.Hold, error) {
	rows, err := db.Query(ctx,
		`SELECT id::text, route_id::text, type, color, x, y, z
		   FROM holds WHERE route_id = $1`, routeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []*model.Hold
	for rows.Next() {
		h := &model.Hold{Coordinate: &model.Vector3d{}}
		var holdType string
		if err := rows.Scan(&h.ID, &h.RouteID, &holdType, &h.Color,
			&h.Coordinate.X, &h.Coordinate.Y, &h.Coordinate.Z); err != nil {
			return nil, err
		}
		h.Type = model.HoldType(holdType)
		out = append(out, h)
	}
	return out, rows.Err()
}
