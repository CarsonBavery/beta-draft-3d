# BetaDraft3D

A web platform for climbing gyms to visualize routes on 3D wall scans, manage the route-setting workflow, and allow climbers to log their sends.

## Stack

| Layer | Technology |
|---|---|
| Web app | Next.js 14 (App Router) + React Three Fiber |
| API | Go 1.26 + gqlgen (GraphQL) |
| Database | PostgreSQL 16 |
| 3D processing | Python (Open3D) — mesh-processor service |
| Asset storage | AWS S3 (`.glb` wall meshes) |
| Monorepo | Turborepo + npm workspaces |

## Repository Layout

```
betadraft3d-monorepo/
├── apps/
│   └── web/                  # Next.js web app
├── packages/
│   ├── types/                # Shared TypeScript types
│   ├── ui-core/              # Shared geometry utilities
│   └── api-client/           # GraphQL client (graphql-request)
├── services/
│   ├── core-api/             # Go GraphQL API + auth
│   └── mesh-processor/       # Python 3D asset optimizer
└── scripts/
    ├── gen-walls.mjs         # Generates the seeded gym walls (public/walls/*.glb)
    ├── gen-holds.mjs         # Generates the hold library models (public/holds/*.glb)
    └── lib/glb.mjs           # Dependency-free glTF binary + PNG writer
```

## Prerequisites

- **Node.js** ≥ 20
- **Go** ≥ 1.26
- **Python** ≥ 3.11 (for mesh-processor only)
- **PostgreSQL** 16 running locally

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Set up the database

```bash
# Apply schema
psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/schema.sql

# Apply seed data (dev gym, walls, setter account, hold library + inventory)
psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/seed.sql
```

Upgrading an existing dev database instead? Apply the files in `services/core-api/internal/db/migrations/` in order, then re-run `seed.sql` (it is idempotent).

Default connection string: `postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable`

### 3. Environment variables

The API reads these from the shell environment — no `.env` file required for local dev:

| Variable | Default | Notes |
|---|---|---|
| `APP_ENV` | (unset) | `production` turns on the checks below, `Secure` cookies, and hides `/playground` |
| `DATABASE_URL` | `postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable` | PostgreSQL connection string; required in production |
| `BETADRAFT_JWT_SECRET` | `betadraft_dev_secret_change_in_production_now!!` | Must match between Go API and Next.js middleware. In production it must be set, non-default and ≥ 32 characters, or the API refuses to start |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated origins allowed to call the API cross-origin with cookies |
| `MESH_PROCESSOR_TOKEN` | (unset) | Shared secret the mesh-processor sends as `Authorization: Bearer …` to call `updateWallMesh`. Unset = that mutation is disabled |

Passwords are per-user bcrypt hashes (`users.password_hash`). To set one:

```bash
cd services/core-api
go run ./cmd/hashpw 'new password'   # prints a hash to store in users.password_hash
```

Failed sign-ins are throttled per email address (`internal/auth/ratelimit.go`).

### 4. Run locally

Open two terminal tabs:

**Tab 1 — Go API (port 8080)**
```bash
cd services/core-api
go run ./cmd/server/...
```

**Tab 2 — Next.js web app (port 3000)**
```bash
cd apps/web
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

### 5. Log in (dev)

Navigate to [http://localhost:3000/login](http://localhost:3000/login).  
Dev credentials are pre-filled: `setter@verticalworld.com` / `betadraft_dev`

## Key URLs

| Path | Description |
|---|---|
| `/` | Setter workspace — 3D wall, create routes, place holds (sign in to set) |
| `/gyms` | Gym finder |
| `/gyms/[gymId]` | Gym detail — walls with route counts |
| `/gyms/[gymId]/holds` | Hold library — every hold the gym owns, with on-wall / free counts |
| `/gyms/[gymId]/walls/[wallId]` | 3D wall viewer + route list |
| `/gyms/[gymId]/walls/[wallId]/routes/[routeId]` | Route detail + tick logging |
| `/login` | Login page |
| `http://localhost:8080/playground` | GraphQL playground |

## Development Notes

### Regenerating GraphQL boilerplate

After editing `services/core-api/internal/graph/schema.graphql`:

```bash
cd services/core-api
go run github.com/99designs/gqlgen generate
```

Keep helper functions in `internal/graph/resolvers_helpers.go`, not `schema.resolvers.go` — gqlgen comments out any non-resolver code it finds in the resolvers file when regenerating.

### Generating the wall meshes

```bash
node scripts/gen-walls.mjs
```

Writes the two seeded walls to `apps/web/public/walls/*.glb`: plywood panels at slab, vertical and overhang angles (with kickers), a tileable painted texture with sheet seams and a t-nut grid, crash mats and a floor. Each wall is described as a list of sections with a height → depth profile, so a new gym layout is a few lines in the `WALLS` table. Meshes whose name starts with `noplace` (mats, floor) are scenery: the viewer frames the camera on the rest and won't mount holds on them.

### Generating the hold library models

```bash
node scripts/gen-holds.mjs
```

Writes original, procedurally shaped holds (jugs, crimps, slopers, pinches, pockets, volumes) to `apps/web/public/holds/*.glb`. The `DESIGNS` list in the script must match the `hold_designs` rows in `seed.sql`. Any hold model — generated or uploaded — follows one convention: flat back on the XY plane, +Z out of the wall, +Y up, metres. The viewer aligns +Z to the wall's surface normal when a setter mounts it.

### Killing stale dev servers (Windows / Git Bash)

If a port is already in use from a previous session:

```bash
# Find and kill the process on port 8080
netstat -ano | grep ":8080 " | awk '{print $5}' | xargs -I{} taskkill //F //PID {}

# Find and kill the process on port 3000
netstat -ano | grep ":3000 " | awk '{print $5}' | xargs -I{} taskkill //F //PID {}
```

## Build Phases

| Phase | Description | Status |
|---|---|---|
| 1–3 | Monorepo scaffold, Next.js, shared packages | Done |
| 4 | GraphQL schema + gqlgen resolvers | Done |
| 5 | PostgreSQL connection + migrations | Done |
| 6 | Hold rendering (R3F sphere markers) | Done |
| 7 | Real `.glb` mesh loading via `useGLTF` | Done |
| 8 | Route setter workflow UI (create route, place holds) | Done |
| 9 | JWT auth (login/logout/me, Edge middleware) | Done |
| 10 | Tick logging (`/routes` list + `/routes/[id]` detail) | Done |
| 11 | mesh-processor S3 integration (pipeline is currently simulated) | Partial |
| 12 | Route lifecycle management (draft/active/archived) | Done |
| 13 | App shell + global navigation | Done |
| 14 | Hold visualization (sequence numbers, path line, info card) | Done |
| 15 | Gym finder + wall-scoped routes | Done |
| — | Visual polish: generated gym walls, lighting, camera | Done |
| — | Security hardening: real passwords, authz on ticks + wall meshes, CORS allowlist, production config checks | Done |
| Next | CI, deploy | Planned |
