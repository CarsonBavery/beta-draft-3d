# Project Blueprint: BetaDraft3D

## 1. Project Overview & Architecture
BetaDraft3D is a web and mobile platform designed for climbing gyms and route setters to visualize routes on 3D wall scans, manage setting workflows, and allow users to log ("tick") completed climbs.

### Tech Stack Strategy
To maximize token efficiency and code reuse across web/mobile interfaces, the project utilizes a unified, component-driven ecosystem:
* **Monorepo Architecture:** Managed via `turborepo` or `npm workspaces` to share types, business logic, and geometric utilities between clients.
* **Frontend Clients:** * **Web App:** React.js + Next.js (App Router) for admin tools, gym dashboards, and public routes.
    * **Mobile App:** React Native (via Expo) sharing standard hooks and API queries with the web tier.
    * **3D Render Engine:** Three.js wrapped via React Three Fiber (`@react-three/fiber`). This allows declarative 3D hold elements to map directly to React state elements across platforms.
* **Backend & API:** Go (Golang) for high-performance data manipulation, concurrent file processing, and spatial math. Exposed via a **GraphQL** API layer.
* **Database & Storage:** PostgreSQL with geometric indices, paired with AWS S3 for hosting asset meshes.
* **3D Processing Worker:** A background microservice built in Python (using Open3D and Draco compression) to downsample raw photogrammetry/LiDAR scans into optimized `.glb` assets.

---

## 2. Token-Optimized Project Initialization
*Claude Code Instruction: Use the structure below to initialize the repository. Avoid creating redundant files or verbose boilerplate. Focus on skeletal definition and structural correctness.*

### Workspace Directory Layout
```text
betadraft3d-monorepo/
├── apps/
│   ├── web/                         # Next.js Application
│   │   ├── next.config.js           # transpilePackages for workspace TS sources
│   │   ├── tsconfig.json
│   │   ├── package.json
│   │   └── src/app/
│   │       ├── globals.css
│   │       ├── layout.tsx
│   │       ├── page.tsx             # renders <DevHUD />
│   │       └── components/
│   │           ├── DevHUD.tsx       # 'use client'; owns hold state; lazy-loads WallViewer
│   │           ├── StatusPanel.tsx  # Dev overlay: build status checklist + hold log
│   │           └── WallViewer.tsx   # R3F canvas; accepts onHoldPlaced?(coord) callback
│   └── mobile/                      # React Native / Expo Application
│       ├── src/
│       └── package.json
├── packages/
│   ├── api-client/          # Shared GraphQL generation / Fetchers
│   │   └── tsconfig.json
│   ├── types/               # Common Type/Interface Definitions (Shared models)
│   │   └── tsconfig.json
│   └── ui-core/             # Shared presentation-less utilities and core mathematics
│       └── tsconfig.json
├── services/
│   ├── core-api/            # Go backend (GraphQL service)
│   │   ├── cmd/server/
│   │   ├── internal/
│   │   └── go.mod
│   └── mesh-processor/      # Python 3D optimization microservice
│       ├── main.py
│       └── requirements.txt
├── package.json             # Monorepo Orchestration (npm workspaces; use * not workspace:*)
└── turbo.json

---

## 3. Roadmap

Each phase is a vertical slice — shippable on its own, gates the next.

### Phase 4 — GraphQL Schema + Go Resolvers *(next)*
Define the SDL and generate resolver stubs via gqlgen. Implement read queries first.
- `internal/graph/schema.graphql` — types: Gym, Wall, Route, Hold, Tick; queries: `gyms`, `gym(id)`, `routes(gymId)`, `route(id)`; mutations: `createRoute`, `placeHold`, `logTick`
- Run `go generate ./...` to produce `internal/graph/generated.go` and resolver stubs
- Implement stub resolvers returning hard-coded fixtures (no DB yet) so the GraphQL playground works end-to-end
- **Dependency:** None — can proceed immediately.

### Phase 5 — PostgreSQL Connection + Migrations
Wire a real DB into the resolvers. The schema SQL already exists.
- Add `pgx/v5` to `go.mod`; create `internal/db/db.go` with a pgx connection pool initialized from `DATABASE_URL` env var
- Apply `schema.sql` to a local Postgres instance (document the `psql` command in the blueprint)
- Replace fixture resolvers with real `pgx` queries
- **Dependency:** Phase 4 resolvers exist to wire into.

### Phase 6 — Hold Rendering on the Wall (Frontend)
The click handler captures coordinates; now render them as markers.
- `HoldMarker` component: small R3F sphere mesh at a `Vector3D` coordinate, color-coded by `Hold.type` (start=green, hand=blue, foot=yellow, finish=red)
- WallViewer accepts `holds: Hold[]` prop; renders `<HoldMarker>` for each
- DevHUD passes its local `holds` state into WallViewer
- **Dependency:** None — purely frontend, works without the API.

### Phase 7 — Load Real `.glb` Mesh
Replace the placeholder box geometry with a real wall scan asset.
- WallViewer accepts optional `meshUrl?: string`; uses `@react-three/drei`'s `useGLTF` hook to load it; falls back to box geometry when undefined
- Plumb `meshUrl` from `Wall.meshUrl` (GraphQL) → DevHUD → WallViewer
- **Dependency:** Phase 4 (to query `Wall.meshUrl`); mesh-processor (Phase 11) for real assets, but a manually placed `.glb` in `public/` works for testing.

### Phase 8 — Route Setter Workflow UI
The core product loop: create a route, place holds, save.
- Mode toggle in DevHUD: `view | set` — set mode enables hold placement clicks
- Hold type selector panel (start / hand / foot / finish) visible in set mode
- Route creation form: name, grade — fires `createRoute` mutation, receives `routeId`
- Each hold click in set mode fires `placeHold(routeId, coord, type)` mutation
- **Dependency:** Phases 5 + 6.

### Phase 9 — Auth
Gate setter tools behind a login. Public route viewing stays open.
- JWT issued by the Go API on `POST /auth/login`; stored in an httpOnly cookie
- Next.js middleware protects `/set/*` routes; public `/routes/*` is open
- Add `userId` to `Tick` and `setterId` to `Route` resolvers
- **Dependency:** Phase 8 (something worth protecting exists).

### Phase 10 — Tick Logging (User-Facing)
- Route list page (`/routes`) — fetches `routes(gymId)`, shows grade + name
- Route detail page (`/routes/[id]`) — shows WallViewer in read-only mode with holds rendered
- "Log tick" button → `logTick(routeId, attempts)` mutation
- **Dependency:** Phases 6 + 7 (viewer must show holds and real mesh).

### Phase 11 — mesh-processor Integration
- Test CLI end-to-end: `python main.py <input.ply> <output.glb>` with a real scan file
- Add S3 upload step: after export, upload `.glb` to S3 and print the URL
- Store URL in `Wall.meshUrl` via a `updateWallMesh(wallId, meshUrl)` mutation
- **Dependency:** Phase 5 (DB must exist to store the URL).

### Phase 12 — Route Lifecycle Management
Setters can edit and retire routes; the system enforces a status workflow.
- DB: add `status TEXT NOT NULL DEFAULT 'active'` to `routes` (`draft | active | archived`)
- Schema: `updateRoute(id, name, grade)` and `archiveRoute(id)` mutations + resolvers
- UI: `/routes/[id]` shows Edit / Archive controls for the owning setter (auth-gated)
- Route list defaults to `status = 'active'`; archived routes hidden from public list
- **Dependency:** Phase 10 (route detail page to place controls on).

### Phase 13 — Hold Visualization Enhancement
Richer hold rendering to match real route-setting conventions.
- Sequence numbers: each HoldMarker renders its 1-based index as a text label
- Route path line: `<Line>` (drei) connecting holds in placement order
- Hold click in view mode → info tooltip (type, position, sequence)
- WallViewer gains `readOnly` prop — disables click-to-place without removing OrbitControls
- **Dependency:** Phases 6 + 10 (holds rendered; route detail view exists).

### Phase 14 — Public Route Viewer & Sharing
Anyone can view a route without logging in; routes are shareable by URL.
- `/routes/[id]` is fully public (no auth cookie required)
- Route page shows setter display name, grade badge, set date
- QR code component (pure JS, no external lib) generating a data-URL for the route URL
- `route(id)` GraphQL query returns `setter { displayName }` (add join to users table in resolver)
- **Dependency:** Phase 12 (route status; archived routes return 404 or "not active" message).

### Phase 15 — Gym Dashboard + Route Search
Setters get a management overview; all users get search/filter.
- `/gym` dashboard (setter auth) — route count by grade (SVG bar chart, no lib), recent-activity feed
- Route list gains grade-range filter, setter filter, status filter (active/archived toggle)
- Go API: `routes(gymId)` query gains optional `grade`, `setterId`, `status` filter args
- **Dependency:** Phases 10 + 14.

---
> **⚑ After Phase 15 — One-Time Full Project Re-read**
> Before starting Phase 16, perform a full read of every source file in the monorepo to reconcile the blueprint's mental model with actual code state. This re-read happens **once** at this checkpoint; do not repeat it unless explicitly requested in a future session.
---

### Phase 16 — User Profile + Tick History
- `/profile` page (auth required) — tick log table (route name, grade, date, attempts)
- Grade histogram: simple inline SVG bar chart, one bar per grade in the V-scale
- Progression stat: earliest send date per grade (first V-grade ladder)
- **Dependency:** Phase 9 (auth), Phase 10 (ticks exist in DB).

### Phase 17 — Route Photos
- Go API: `GET /api/storage/upload-url?key=<filename>` returns an S3 presigned PUT URL
- Go API: `addRoutePhoto(routeId, photoUrl)` mutation; new `route_photos` table
- Frontend (setter only): file picker on route detail → upload to S3 → mutation to record URL
- Route detail page: photo carousel (basic `<img>` grid, no lib)
- **Dependency:** Phase 11 (S3 credentials already wired), Phase 14 (public route detail).

### Phase 18 — Performance & Production Polish
- Error boundary wrapping `<WallViewer>` — fallback card if Three.js crashes or GLB 404s
- Loading skeletons for route list and detail (CSS animation, no lib)
- Optimistic UI for tick logging — tick appears immediately, reverts on API error
- Proper `/404` and `/error` Next.js pages
- `next build` bundle analysis; identify and lazy-load any chunks > 200 kB
- **Dependency:** All prior web phases.

### Phase 19 — Mobile App (Expo)  *(deferred)*
Previously Phase 12; delayed until web app is fully production-ready.
- Wire up Expo entry point (`apps/mobile/src/`) with expo-router
- Route list screen using the shared `api-client` and `types`
- Read-only WallViewer via `expo-gl` + `@react-three/fiber` (Expo config)
- **Dependency:** Phases 8 + 10 + full web feature parity.

---

## 4. Context Ledger — Status Matrix

**Last Structural Change:** 2026-07-06 — Phase 11 complete. Tick logging user flow added. `/routes` list page (`apps/web/src/app/routes/page.tsx`): fetches `routes(gymId)`, grade-colored badges, hold counts, dates, links to detail. `/routes/[id]` detail page (`apps/web/src/app/routes/[id]/page.tsx`): full-viewport read-only WallViewer (no `onHoldPlaced`), info panel overlay (top-right) with grade badge, hold type breakdown, tick form (attempts 1–5 selector, confirm button, success/error state); checks `/api/auth/me` on mount — shows "Sign in to log a tick" link when unauthenticated. `logTick(routeId, userId, attempts)` mutation wired. StatusPanel updated to Phase 10 / 2026-07-05. Next: Phase 12 — Route Lifecycle Management.
**Blockers:** None.

### Known Quirks
- `npm install` requires `--legacy-peer-deps` — Expo's react-navigation packages have unresolved peer dep conflicts with react-native-screens under npm (pnpm resolves this automatically).
- All workspace cross-references use `"*"` (plain semver), **not** `"workspace:*"` — the latter is pnpm-only and breaks npm install.
- Workspace packages (`packages/*`) ship raw TypeScript source (`"main": "./src/index.ts"`). Next.js transpiles them via `transpilePackages` in `next.config.js`; standalone `tsc` builds use each package's own `tsconfig.json`.
- **PostgreSQL 16** runs as Windows service `postgresql-x64-16`. `psql` is at `C:\Program Files\PostgreSQL\16\bin\psql.exe` (not on PATH). Use `$env:PGPASSWORD = "betadraft_dev"` before invoking it. Default `DATABASE_URL`: `postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable`. To re-apply schema: `psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/schema.sql`. Seed: same command with `seed.sql`.
- gqlgen was upgraded from v0.17.49 → v0.17.93 on first use — `golang.org/x/tools@v0.22.0` (bundled with .49) has an `invalid array length` compile error under Go 1.26. Pin gqlgen at v0.17.93 or higher.
- To regenerate GraphQL boilerplate after schema changes: `cd services/core-api && go run github.com/99designs/gqlgen generate`.
- **JWT secret sync:** `BETADRAFT_JWT_SECRET` must match between Go API and Next.js middleware. Both default to `betadraft_dev_secret_change_in_production_now!!`. In production, set via environment config on both services.
- **Post-Phase 15 re-read (one time):** Before Phase 16, do a full source re-read to reconcile blueprint with code state. This is a single scheduled checkpoint — do not repeat unless explicitly requested.

| Component | Type | Status |
|---|---|---|
| Root `package.json` | Config | [Completed] |
| Root `turbo.json` | Config | [Completed] |
| `apps/web` | Next.js App | [Completed] |
| `apps/web/tsconfig.json` | Config | [Completed] |
| `apps/web/next.config.js` | Config — transpilePackages | [Completed] |
| `apps/web/src/app/globals.css` | Styles | [Completed] |
| `apps/web/src/app/page.tsx` | Entry Point | [Completed] |
| `apps/web/src/app/layout.tsx` | Entry Point | [Completed] |
| `apps/web/src/app/components/WallViewer.tsx` | R3F Canvas — onHoldPlaced callback | [Completed] |
| `apps/web/src/app/components/DevHUD.tsx` | Client State Owner | [Completed] |
| `apps/web/src/app/components/StatusPanel.tsx` | Dev Overlay | [Completed] |
| `apps/mobile` | Expo App | [Completed] |
| `packages/types` | Shared Package | [Completed] |
| `packages/types/src/index.ts` | Shared Type Package | [Completed] |
| `packages/types/tsconfig.json` | Config | [Completed] |
| `packages/ui-core` | Shared Package | [Completed] |
| `packages/ui-core/tsconfig.json` | Config | [Completed] |
| `packages/api-client` | Shared Package | [Completed] |
| `packages/api-client/tsconfig.json` | Config | [Completed] |
| `services/core-api` | Go Service | [Completed] |
| `services/core-api/go.mod` | Config | [Completed] |
| `services/core-api/cmd/server/main.go` | Go Core API Skeleton | [Completed] |
| `services/core-api/internal/db/schema.sql` | DB Schema | [Completed] |
| `services/core-api/internal/` | Directory | [Completed] |
| `services/mesh-processor` | Python Service | [Completed] |
| `services/mesh-processor/main.py` | Python Optimization Worker | [Completed] |
| `services/mesh-processor/requirements.txt` | Config | [Completed] |
| **— Phase 4: GraphQL Schema + Go Resolvers —** | | |
| `services/core-api/gqlgen.yml` | gqlgen Config | [Completed] |
| `services/core-api/tools.go` | go:build tools | [Completed] |
| `services/core-api/internal/graph/schema.graphql` | GraphQL SDL | [Completed] |
| `services/core-api/internal/graph/generated.go` | gqlgen Output | [Completed] |
| `services/core-api/internal/graph/model/models_gen.go` | gqlgen Models | [Completed] |
| `services/core-api/internal/graph/resolver.go` | Resolver + In-Memory Fixtures | [Completed] |
| `services/core-api/internal/graph/schema.resolvers.go` | Query + Mutation Implementations | [Completed] |
| **— Phase 5: PostgreSQL Connection —** | | |
| `services/core-api/internal/db/db.go` | pgx/v5 Connection Pool | [Completed] |
| `services/core-api/internal/db/schema.sql` | Updated — added ticks table | [Completed] |
| `services/core-api/internal/db/seed.sql` | Dev Seed Data | [Completed] |
| DB: betadraft3d on localhost:5432, schema + seed applied | Environment | [Completed] |
| **— Phase 6: Hold Rendering —** | | |
| `apps/web/src/app/components/HoldMarker.tsx` | R3F Hold Sphere (z+0.09 offset, 16-seg) | [Completed] |
| WallViewer `holds: Hold[]` prop + marker render loop | Feature | [Completed] |
| DevHUD `holds: Hold[]` state; click → Hold{id, type, color, coord} | Feature | [Completed] |
| **— Phase 7: Real Mesh Loading —** | | |
| WallViewer `meshUrl?: string` prop + useGLTF + Suspense fallback | Feature | [Completed] |
| `WallMeshGLTF` component — `<primitive object={scene}>` with click handler | Feature | [Completed] |
| DevHUD `meshUrl` state + `useEffect` API fetch → WallViewer | Feature | [Completed] |
| `scripts/gen-test-wall.mjs` — Node.js GLB generator (4m×6m plane) | Script | [Completed] |
| `apps/web/public/test-wall.glb` — test asset (1068 bytes, POSITION+NORMAL) | Asset | [Completed] |
| `seed.sql` walls `mesh_url` updated to `/test-wall.glb`; live DB patched | Data | [Completed] |
| **— Phase 8: Route Setter Workflow —** | | |
| `apps/web/src/app/components/SetterPanel.tsx` — mode toggle, route form, type selector | UI | [Completed] |
| DevHUD `mode`/`holdType`/`activeRoute`/`creating` state | Feature | [Completed] |
| `handleCreateRoute` → `createRoute` mutation (DEV_GYM_ID + DEV_SETTER_ID) | Feature | [Completed] |
| `handleHoldPlaced` async → `placeHold` mutation; fallback to local hold | Feature | [Completed] |
| `onHoldPlaced` gated: only active when `mode === 'set' && activeRoute !== null` | Feature | [Completed] |
| **— Phase 9: Auth —** | | |
| `services/core-api/internal/auth/auth.go` — HS256 JWT, httpOnly cookie | Package | [Completed] |
| `POST /auth/login` (DEV_PASSWORD), `GET /auth/me`, `POST /auth/logout` | Routes | [Completed] |
| CORS middleware (origin-reflected, credentials: true) | Middleware | [Completed] |
| `apps/web/next.config.js` rewrites — `/api/*` → Go API (same-origin cookies) | Config | [Completed] |
| `apps/web/src/middleware.ts` — Edge JWT guard on `/set/*` via `jose` | Middleware | [Completed] |
| `apps/web/src/app/login/page.tsx` — login form (dev creds pre-filled) | Page | [Completed] |
| DevHUD `user` state from `/api/auth/me`; replaces hardcoded `DEV_SETTER_ID` | Feature | [Completed] |
| SetterPanel shows "Sign in →" link when `user === null` | Feature | [Completed] |
| `packages/api-client` URL changed to `/api/graphql`; `credentials: 'include'` | Config | [Completed] |
| **— Phase 10: Tick Logging —** | | |
| `apps/web/src/app/routes/page.tsx` — grade badges, hold counts, date, links | Route List Page | [Completed] |
| `apps/web/src/app/routes/[id]/page.tsx` — read-only WallViewer, info panel overlay | Route Detail Page | [Completed] |
| `logTick` mutation + attempts selector (1–5) + auth-gated tick form | Feature | [Completed] |
| **— Phase 11: mesh-processor Integration —** | | |
| `services/mesh-processor/main.py` — `.ply` header parsing, Stage 4 S3 upload (boto3), `--wall-id`/`--api-url` flags | Feature | [Completed] |
| `services/mesh-processor/requirements.txt` — added `boto3>=1.34.0` | Config | [Completed] |
| `schema.graphql` — `updateWallMesh(wallId, meshUrl): Wall!` mutation | Schema | [Completed] |
| `internal/graph/schema.resolvers.go` — `UpdateWallMesh` resolver (`UPDATE walls SET mesh_url`) | Resolver | [Completed] |
| `internal/graph/resolvers_helpers.go` — extracted `wallsForGym`/`holdsForRoute` (gqlgen hygiene) | Refactor | [Completed] |
| **— Phase 12: Route Lifecycle Management —** | | |
| DB `status` column on routes; `updateRoute`/`archiveRoute` mutations | Feature | [Not Started] |
| Route list filtered to `status = active` by default | Feature | [Not Started] |
| Route detail: Edit / Archive controls (setter-only, auth-gated) | UI | [Not Started] |
| **— Phase 13: Hold Visualization Enhancement —** | | |
| Hold sequence number labels on HoldMarker | Feature | [Not Started] |
| Route path `<Line>` connecting holds in order | Feature | [Not Started] |
| Hold click info tooltip in view mode | Feature | [Not Started] |
| WallViewer `readOnly` prop | Feature | [Not Started] |
| **— Phase 14: Public Route Viewer & Sharing —** | | |
| `/routes/[id]` fully public (no auth required) | Feature | [Not Started] |
| Route page: setter display name, grade badge, set date | UI | [Not Started] |
| QR code component (pure JS, data-URL) | Feature | [Not Started] |
| `route(id)` resolver joins users for `setter.displayName` | Feature | [Not Started] |
| **— Phase 15: Gym Dashboard + Route Search —** | | |
| `/gym` dashboard: grade histogram (SVG), activity feed | Page | [Not Started] |
| Route list grade/setter/status filter args (Go API + UI) | Feature | [Not Started] |
| **⬆ ONE-TIME RE-READ after Phase 15 before Phase 16** | Checkpoint | [Not Started] |
| **— Phase 16: User Profile + Tick History —** | | |
| `/profile` page: tick log, grade histogram, progression ladder | Page | [Not Started] |
| **— Phase 17: Route Photos —** | | |
| S3 presigned upload URL endpoint; `route_photos` table | Feature | [Not Started] |
| Photo picker (setter) + carousel (public) on route detail | UI | [Not Started] |
| **— Phase 18: Performance & Production Polish —** | | |
| Error boundary for WallViewer | Feature | [Not Started] |
| Loading skeletons (route list + detail) | UI | [Not Started] |
| Optimistic UI for tick logging | Feature | [Not Started] |
| `/404` + `/error` Next.js pages | Pages | [Not Started] |
| **— Phase 19: Mobile App (deferred) —** | | |
| `apps/mobile/src/` expo-router entry + screens | Expo App | [Not Started] |