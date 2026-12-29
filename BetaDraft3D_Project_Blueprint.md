# Project Blueprint: BetaDraft3D

## 1. Project Overview & Architecture
BetaDraft3D is a web and mobile platform for climbing gyms to publish their 3D wall scans, allow route setters to place and manage routes on those walls, and let climbers discover routes and log their sends.

**Core model:** Gyms and their walls are a curated, admin-seeded catalogue — not user-created. Each gym has one or more physical walls, each represented by a processed `.glb` mesh stored in S3. Routes exist on a specific wall (not just a gym); the 3D render of that wall with hold markers is the canonical route visualization. There are no flat photos of routes — the 3D interactive view is the only viewing surface.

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
│   └── web/                         # Next.js Application
│   │   ├── next.config.js           # transpilePackages for workspace TS sources
│   │   ├── tsconfig.json
│   │   ├── package.json
│   │   └── src/app/
│   │       ├── globals.css
│   │       ├── layout.tsx
│   │       ├── page.tsx             # renders <DevHUD />
│   │       └── components/
│   │           ├── DevHUD.tsx       # 'use client'; owns hold state; lazy-loads WallViewer
│   │           └── WallViewer.tsx   # R3F canvas; accepts onHoldPlaced?(coord) callback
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

Each phase is a vertical slice — shippable on its own, gates the next. Phases 4–15 below are kept as the original record; current plan starts at [Where the project stands](#where-the-project-stands).

### Phase 4 — GraphQL Schema + Go Resolvers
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

### Phase 13 — App Shell + Global Navigation
Establish a consistent UI foundation before the remaining pages are built. Every subsequent phase drops into this shell automatically.
- `<AppNav>` component: sticky top bar with logo, nav links (Find a Gym | Routes), and an auth-state pill (Sign In → `/login` when logged out; email + Sign Out when logged in)
- `apps/web/src/app/layout.tsx` updated to render `<AppNav>` above `{children}`
- Shared `useAuth()` hook (`packages/ui-core` or a new `hooks/useAuth.ts`) — fetches `/api/auth/me` once on mount, caches result in module-level state so every page gets the same user object without duplicate requests
- Consistent dark-theme token file (`src/app/theme.ts`) — colour + spacing constants used across all pages going forward (replaces per-file inline constants)
- `/login` and `/register` pages use a centred card layout (no nav); all other pages render inside the shell
- **Dependency:** None — purely frontend. Observable: nav bar appears across all pages.

### Phase 14 — Hold Visualization Enhancement
Richer hold rendering to match real route-setting conventions.
- Sequence numbers: each `HoldMarker` renders its 1-based index as a `<Text>` sprite (drei `<Text>` component, no external font file needed)
- Route path line: `<Line>` (drei) connecting holds in placement order as a thin coloured polyline
- Hold click in view mode → floating info card overlay (type, sequence number, XYZ coordinate) — rendered in DOM, not in Three.js scene
- WallViewer gains explicit `readOnly: boolean` prop — when true, disables click-to-place while keeping OrbitControls active; replaces the current implicit "omit onHoldPlaced" pattern
- **Dependency:** Phases 6 + 10 (holds rendered; route detail view exists). Observable: numbered holds, connected path line.

### Phase 15 — Gym Finder + Wall-Scoped Routes
Expose the curated gym catalogue and wire routes to specific walls rather than just gyms.

**Data model correction:** Routes currently store only `gym_id`. Since a route lives on a specific physical wall (each wall has its own `.glb` mesh), routes need a `wall_id` FK. This phase adds it.

- DB: add `city TEXT NOT NULL DEFAULT ''` to `gyms`; migration `002_gym_city.sql`; seed data updated with city for Vertical World
- DB: add `wall_id UUID NOT NULL REFERENCES walls(id)` to `routes`; migration `002b_route_wall.sql`; seed routes assigned to the Main Slab wall. `gym_id` kept on routes as a denormalised shortcut (enforced consistent at write time)
- API: `Gym` type gains `city: String!`; `Wall` gains `routeCount: Int!` (COUNT subquery, no N+1); `Route` type gains `wallId: ID!`; `createRoute` input gains `wallId: ID!`
- `/gyms` page — curated gym card grid (name, city, wall count); no "add a gym" UI — gyms are admin-seeded
- `/gyms/[gymId]` page — gym detail: wall cards with route count and "View Wall" button; clicking a wall opens the 3D wall viewer
- `/gyms/[gymId]/walls/[wallId]` page — full-screen 3D viewer for that wall; route list side-panel showing all active routes on this wall; clicking a route highlights its holds
- `/gyms/[gymId]/walls/[wallId]/routes/[routeId]` page — route detail: same full-screen 3D viewer, only the selected route's holds rendered, info panel overlaid
- Replace hardcoded `DEV_GYM_ID` across frontend; setter workflow `SetterPanel` gains a wall selector
- **Dependency:** Phase 13 (AppNav shell). Observable: Gym Finder + wall-level 3D browser; routes tied to a specific wall's mesh.

---

> **Roadmap re-planned 2026-12-29.** Phases 16 onward replace the earlier 16–22. The old plan added features first and proved the core idea last. This one gets a real wall in front of a real gym as early as is safe, then builds climber features on what that teaches. See [Where the project stands](#where-the-project-stands) for the evidence and [Old phase mapping](#old-phase-mapping) for where each old item went.

### Where the project stands

**Stage: working prototype, not yet a pilot-ready beta.** The setter loop works locally end to end: sign in, create a route, mount inventory holds on a 3D wall, view it, archive it. Nothing is deployed, no real wall has been through the system, and no gym has used it.

| Area | State | What the 2026-12-29 audit found |
|---|---|---|
| 3D viewer + hold library | Strong | The best part of the product. PR #6 makes walls and holds look like a gym |
| Setter workflow | Good, with gaps | Routes are public the moment they are created, with zero holds; `draft` exists in the DB but nothing uses it |
| Route meaning | **Regressed** | The hold-library change dropped start/hand/foot/finish roles, sequence numbers and the path line. A climber cannot tell where a route starts or ends |
| Scan pipeline | **Not real** | `mesh-processor` never reads geometry, even with Open3D installed. It writes a 156-byte GLB with no mesh in it |
| API under load | **Broken** | 10 simultaneous `gyms` requests: 1 succeeded, 9 hung until the client gave up. `Gyms` and `Routes` hold one DB connection while waiting for a second |
| Permissions | **Unsafe** | Any signed-in user can create routes at any gym. Must be fixed before public sign-up opens |
| Auth | In PR #7 | Real passwords and locked-down endpoints; login throttling is still a stub (60 wrong passwords in a row, none blocked) |
| Phone use | Poor | At 390 px wide, the wall page leaves the 3D view 128 px. QR codes will send people to phones |
| Climber features | Minimal | Ticks can be written but never read back |
| Dependencies | At risk | Next.js 14.2.35 has critical advisories with no fix on the 14.x line |
| Tests, CI, deploy | Missing | No CI and no resolver or web tests; the API address is hardcoded to `localhost:8080` |

### Product direction

Existing gym apps (KAYA/Plastick, TopLogger, Griptonite, Vertical-Life) already cover route lists, logging and setter reporting. Profiles, histograms and dashboards bring this product level with them; they do not set it apart. What can:

1. **A true 3D wall** that shows angle, spacing and hold shape better than a photo.
2. **Hold inventory tied to the wall**: what the gym owns, what is up, what is free.

The main risk is setter effort. If entering a route takes much longer than taking a photo, gyms will not keep it up to date. Phases 19 and 20 exist to test that.

**Scan bare walls, not set walls.** Panels rarely change, holds change constantly. One scan per wall, with holds placed digitally, avoids rescanning at every reset.

### Timeline

Sizes are relative (S < M < L), not dates: dates depend on hours available per week. Phase 20 is calendar time, not build time.

| Order | Phase | Size | Exit gate |
|---|---|---|---|
| 1 | 16 — Stabilise the base | M | PRs merged, CI green, 50 simultaneous requests all succeed |
| 2 | 17 — Routes a climber can read | M | A climber can name the start and finish of any route, on a phone |
| 3 | 18 — One real wall | L | A real scanned wall loads on a mid-range phone with holds sitting on its surface |
| 4 | 19 — Pilot-ready | L | A setter outside the project sets a route on the hosted site without help |
| 5 | 20 — Gym pilot | One full reset cycle | **Go / change / stop decision** |
| 6 | 21 — Climber loop | M | Shaped by pilot results |
| 7 | 22 — Gym management | M | Gym runs its own staff, inventory and resets |
| 8 | 23 — Launch polish | M | Ready for gyms nobody on the project knows |
| — | 24 — Native mobile | Deferred | Only if the pilot shows the web app falling short |

**Start now, alongside Phase 16:** find a pilot gym and get permission to scan one bare wall. It is the longest wait on this list, and Phase 18 cannot finish without it.

### Phase 16 — Stabilise the Base *(next)*
- Merge PR #6. Then finish `LoginLimiter.Allow` in PR #7, unskip `TestLoginLimiter`, retarget to `main` and merge
- Fix the connection hang: in `Gyms` and `Routes`, finish reading rows before loading children, and load children in one batched query. Add a concurrency regression test
- Upgrade Next.js to a release `npm audit` accepts (16.5.3 as of this audit). It brings React 19, which needs `@react-three/fiber` 9 and `@react-three/drei` 10, so re-check the viewer by eye
- CI on every PR: `go vet`, `go test` against a Postgres service, `tsc`, `next build`
- Resolver tests for ownership checks and the "last free hold" rule
- **Dependency:** None.

### Phase 17 — Routes a Climber Can Read
- Restore hold roles on `placed_holds`: `start | hand | foot | finish`, plus an explicit `sequence`. Physical kind (jug, crimp…) stays separate from role
- Mark start and finish clearly in 3D; bring back optional sequence numbers and the path line
- New routes start as `draft`, visible only to their setter. Publishing requires at least one start and one finish
- `gym_setters` table (`owner | setter`); every setter mutation checks membership. **Must ship before registration**
- Validate grades on the server
- Phone layout: full-width 3D with the route list in a bottom sheet
- Frame the camera on the route's holds, not the whole wall
- **Dependency:** Phase 16.

### Phase 18 — One Real Wall
- Capture one bare wall with both phone LiDAR and photogrammetry. Check each against tape-measured distances, then keep the better one
- Replace the simulated pipeline with real load, clean-up, decimation, scale and orientation, texture and compression. Keep geometry and texture, and fail loudly: never write a placeholder or a mock URL
- Upload to object storage; use a new key per version so a bad scan can be rolled back without moving placed holds
- Automated check: the output has triangles, is in metres and stands upright
- Set a file-size and frame-rate budget from measurements on a real phone
- **Dependency:** Phase 16; access to a gym wall. Can overlap Phase 17.

### Phase 19 — Pilot-Ready
- Hosted web, API, database and storage; API address from configuration; migrations run by a tool, not by hand
- Database backups with one tested restore; error reporting for web and API
- Registration and password reset; remove pre-filled dev credentials from the login page; no seed account in production
- Speed up setting: undo, move a placed hold, duplicate, and **stand-in holds** (kind + size + colour) so a gym need not model everything it owns
- Share: copy link and printable QR code that opens the route in 3D, no login needed
- Error boundary and loading states around the viewer
- **Dependency:** Phases 17 + 18.

### Phase 20 — Gym Pilot
One gym, one wall, one full reset cycle. Agree the targets with the gym **before** starting. Measure:
- Setter time per route, compared with the gym's current method
- Share of routes on the wall that are correct in the app, checked weekly
- QR scans per route, and how many climbers come back
- Whether setters are still using it in the last week without being asked

**Decision:** *Go* → Phase 21. *Setting is too slow* → fix that before any new feature. *Climbers don't return to 3D* → refocus on setter and inventory tools, or stop.
- **Dependency:** Phase 19.

### Phase 21 — Climber Loop
- Ticks readable: history, grade spread, first send per grade
- Grade and quality feedback on a route, visible to its setter
- Filter by grade and by "not sent yet"
- `/profile` with editable display name; account deletion
- **Dependency:** Phase 20 decision.

### Phase 22 — Gym Management
- Owners invite and remove setters
- Inventory editing in the app: add designs, colours and quantities; upload a hold model
- Wall reset: archive every route on a wall in one step and return its holds to inventory
- Dashboard: grade spread, route age, setter feedback summary
- **Dependency:** Phase 20 decision.

### Phase 23 — Launch Polish
- Accessibility: keyboard use, contrast, and never colour alone to identify holds
- `not-found` and `error` pages; bundle and load-time pass against the Phase 18 budget
- Privacy policy, terms, and gym onboarding guide including how to scan
- **Dependency:** Phases 21 + 22.

### Phase 24 — Native Mobile *(deferred)*
Try an installable web app first. Build native only if the pilot shows a need the web cannot meet. `apps/mobile` was removed in Phase 15.

### Old phase mapping

| Old phase | Now |
|---|---|
| 11 mesh-processor (was marked complete) | 18 |
| 14 sequence numbers and path line (lost in the hold-library change) | 17 |
| 16 Real auth | bcrypt in PR #7 → 16; registration → 19 |
| 17 Sharing and QR | 19 |
| 18 Profile and tick history | 21 |
| 19 Setter dashboard and gym roles | roles → 17; the rest → 22 |
| 20 Isolated 3D view | framing → 17; a separate page only if the pilot asks for it |
| 21 Production polish | split across 16, 19, 23 |
| 22 Mobile app | 24 |

---

## 4. Context Ledger — Status Matrix

**Last Structural Change:** 2026-12-29 — Full audit and re-plan; no code changed. Next: Phase 16 — Stabilise the Base.

**Hold library:** 2026-12-10 — PR #5. `hold_designs`, `hold_inventory` and `placed_holds` replace the typed `holds` table; `HoldModel.tsx` replaces `HoldMarker.tsx`; `StatusPanel.tsx`, `/routes/[id]` and `apps/mobile` removed.

**Phase 15:** 2026-07-23 — Phase 15 complete. Gym Finder + Wall-Scoped Routes. `schema.graphql`: `Gym.city: String!`, `Wall.routeCount: Int!`, `Route.wallId: ID!`, `CreateRouteInput.wallId: ID!`, `wall(id: ID!): Wall` query added, `routes(gymId: ID, wallId: ID)` both args now nullable. DB migrations `002_gym_city.sql` + `002b_route_wall.sql` applied. `seed.sql` updated with `city='Seattle'` and `wall_id` on routes. Go resolvers: `routeColumns` gains `wall_id::text`, `scanRoute` scans `WallID`, `wallsForGym` adds `routeCount` subquery, `Gyms`/`Gym` scan `city`, new `Wall` resolver with routeCount, `Routes` updated to accept nullable `gymID *string` / `wallID *string`. `resolvers_helpers.go`: `wallsForGym` updated with routeCount scalar subquery. Frontend: `AppNav.tsx` "Routes" link → "Find a Gym" → `/gyms`; `DevHUD.tsx` replaces `DEV_GYM_ID` + `MESH_QUERY` with `GYMS_QUERY` + `availableWalls`/`selectedWallId` state; `SetterPanel.tsx` adds `walls`/`selectedWallId`/`onWallChange` props + wall selector `<select>`; `routes/page.tsx` → `redirect('/gyms')`; `routes/[id]/page.tsx` adds `wallId` to ROUTE_QUERY. New pages: `gyms/page.tsx` (gym card grid), `gyms/[gymId]/page.tsx` (wall cards with routeCount), `gyms/[gymId]/walls/[wallId]/page.tsx` (flex layout: full-screen WallViewer + right panel with route list, clicking a route highlights its holds), `gyms/[gymId]/walls/[wallId]/routes/[routeId]/page.tsx` (full route detail: tick logging + setter edit/archive controls + wall context breadcrumbs). Next: Phase 16 — Real Auth. Hold visualization enhanced. `HoldMarker.tsx`: wraps sphere in `<group>`, adds `index: number` + `onClick?: () => void` props; renders `<Text>` (drei/troika-three-text) at `[0, 0.14, 0]` above the sphere showing the 1-based sequence number; always `stopPropagation` on click so hold clicks never fire the wall placement handler. `WallViewer.tsx`: adds `readOnly?: boolean` prop — when true, wall click handlers are suppressed and hold clicks open the info card instead; renders `<Line>` (drei) connecting holds in placement order (`color="#94a3b8"`, `lineWidth=1.5`); wraps Canvas in a `position:relative` div so the DOM info card overlay can be absolutely positioned; `selectedHold` state drives a bottom-left card showing hold index, type (with colour dot), and XYZ coordinates; `FONT` token imported from `theme.ts`. `DevHUD.tsx`: changed from `onHoldPlaced={interactive ? fn : undefined}` to `readOnly={!interactive}`. `routes/[id]/page.tsx`: added `readOnly` prop to WallViewer. Next: Phase 15 — Gym Finder + Wall-Scoped Routes.

**Last Structural Change (prev):** 2026-07-09 — Phase 13 complete. App shell established. `src/app/theme.ts`: `NAV_H=48`, `COLORS`, `FONT`, `RADIUS` token constants. `src/app/hooks/useAuth.ts`: module-level cached auth hook (`useAuth()` + `invalidateAuth()`) — single `/api/auth/me` fetch shared across all mounted components. `src/app/components/AppNav.tsx`: sticky top bar with BetaDraft3D logo (links to `/`), Routes nav link (active state via `usePathname`), auth state pill (email + Sign out when logged in; Sign In button when logged out); returns null on `/login`/`/register` so auth pages render full-screen without nav. `layout.tsx` updated to render `<AppNav>` globally. `globals.css`: removed `overflow: hidden` — pages now scroll normally. `WallViewer.tsx` canvas changed from `height: 100vh` to `height: 100%` — container controls height. `DevHUD.tsx` container changed to `height: calc(100vh - 48px)` and uses `useAuth()` + `invalidateAuth()` instead of a local auth fetch. `routes/[id]/page.tsx` likewise uses `useAuth()`, heights adjusted to `calc(100vh - 48px)`. `login/page.tsx` calls `invalidateAuth()` on successful login so AppNav updates immediately on navigation. `SetterPanel.tsx` import of `AuthUser` updated from `./DevHUD` → `../hooks/useAuth`. Next: Phase 14 — Hold Visualization Enhancement.
**Blockers:** Phase 18 needs access to a real gym wall.

### Pull Request Process
After each phase completes, a GitHub PR description is provided as a text response alongside the normal summary. No PR files are stored in the repository.

### Known Quirks
- All workspace cross-references use `"*"` (plain semver), **not** `"workspace:*"` — the latter is pnpm-only and breaks npm install.
- Workspace packages (`packages/*`) ship raw TypeScript source (`"main": "./src/index.ts"`). Next.js transpiles them via `transpilePackages` in `next.config.js`; standalone `tsc` builds use each package's own `tsconfig.json`.
- **PostgreSQL 16** runs as Windows service `postgresql-x64-16`. `psql` is at `C:\Program Files\PostgreSQL\16\bin\psql.exe` (not on PATH). Use `$env:PGPASSWORD = "betadraft_dev"` before invoking it. Default `DATABASE_URL`: `postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable`. To re-apply schema: `psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/schema.sql`. Seed: same command with `seed.sql`.
- gqlgen was upgraded from v0.17.49 → v0.17.93 on first use — `golang.org/x/tools@v0.22.0` (bundled with .49) has an `invalid array length` compile error under Go 1.26. Pin gqlgen at v0.17.93 or higher.
- To regenerate GraphQL boilerplate after schema changes: `cd services/core-api && go run github.com/99designs/gqlgen generate`.
- **JWT secret sync:** `BETADRAFT_JWT_SECRET` must match between Go API and Next.js middleware. Both default to `betadraft_dev_secret_change_in_production_now!!`. In production, set via environment config on both services.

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
| `apps/web/src/app/components/StatusPanel.tsx` | Dev Overlay | [Removed] |
| `apps/mobile` | Expo App | [Removed] |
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
| `services/mesh-processor/main.py` | Python Optimization Worker | [Simulated — Phase 18] |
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
| `apps/web/src/app/components/HoldMarker.tsx` | R3F Hold Sphere (z+0.09 offset, 16-seg) | [Replaced by HoldModel.tsx] |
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
| `services/mesh-processor/main.py` — `.ply` header parsing, Stage 4 S3 upload (boto3), `--wall-id`/`--api-url` flags | Feature | [Simulated — Phase 18] |
| `services/mesh-processor/requirements.txt` — added `boto3>=1.34.0` | Config | [Completed] |
| `schema.graphql` — `updateWallMesh(wallId, meshUrl): Wall!` mutation | Schema | [Completed] |
| `internal/graph/schema.resolvers.go` — `UpdateWallMesh` resolver (`UPDATE walls SET mesh_url`) | Resolver | [Completed] |
| `internal/graph/resolvers_helpers.go` — extracted `wallsForGym`/`holdsForRoute` (gqlgen hygiene) | Refactor | [Completed] |
| **— Phase 12: Route Lifecycle Management —** | | |
| `internal/db/schema.sql` — `status` column added to routes | Schema | [Completed] |
| `internal/db/migrations/001_route_status.sql` — ALTER TABLE for existing dev DB | Migration | [Completed] |
| `schema.graphql` — `status: String!` on Route; `updateRoute`/`archiveRoute` mutations; `UpdateRouteInput` | Schema | [Completed] |
| `internal/auth/auth.go` — `WithUser` / `UserFromContext` context helpers | Feature | [Completed] |
| `cmd/server/main.go` — `authContextMiddleware` injects JWT claims into GraphQL context | Middleware | [Completed] |
| `schema.resolvers.go` — `UpdateRoute` / `ArchiveRoute` (ownership-checked via context); `Routes` filters to `status = 'active'` | Resolver | [Completed] |
| `apps/web/src/app/routes/[id]/page.tsx` — Edit form + Archive confirm for owning setter; Archived badge | UI | [Completed] |
| **— Phase 13: App Shell + Global Navigation —** | | |
| `<AppNav>` component — logo, nav links, auth state pill | UI | [Completed] |
| `layout.tsx` updated to render `<AppNav>` globally | Config | [Completed] |
| `useAuth()` hook — single `/api/auth/me` fetch, module-level cache | Hook | [Completed] |
| `src/app/theme.ts` — shared colour + spacing token file | Config | [Completed] |
| **— Phase 14: Hold Visualization Enhancement —** | | |
| Hold sequence number `<Text>` sprite on each HoldMarker | Feature | [Regressed — Phase 17] |
| Route path `<Line>` (drei) connecting holds in order | Feature | [Regressed — Phase 17] |
| Hold click info card (type, sequence, coordinates) | UI | [Completed] |
| WallViewer explicit `readOnly: boolean` prop | Feature | [Completed] |
| **— Phase 15: Gym Finder + Wall-Scoped Routes —** | | |
| DB `city TEXT` on gyms; migration `002_gym_city.sql` | Schema | [Completed] |
| DB `wall_id UUID FK` on routes; migration `002b_route_wall.sql` | Schema | [Completed] |
| API `Gym.city`, `Wall.routeCount`, `Route.wallId`, `createRoute.wallId` | Schema | [Completed] |
| `/gyms` page — curated gym card grid (name, city, wall count) | Page | [Completed] |
| `/gyms/[gymId]` page — wall cards with route counts + "View Wall" | Page | [Completed] |
| `/gyms/[gymId]/walls/[wallId]` page — full-screen 3D wall viewer + route list | Page | [Completed] |
| `/gyms/[gymId]/walls/[wallId]/routes/[routeId]` page — route detail on wall | Page | [Completed] |
| Replace `DEV_GYM_ID` hardcoding; setter `SetterPanel` wall selector | Refactor | [Completed] |
| **⬆ ONE-TIME RE-READ after Phase 15 before Phase 16** | Checkpoint | [Completed — 2026-12-29 audit] |
| **— Hold Library (PR #5) —** | | |
| Hold designs, inventory and placed holds; library UI | Feature | [Completed] |
| **— Phase 16: Stabilise the Base —** | | |
| Walls and holds look like a gym (PR #6) | Feature | [In Review] |
| Passwords, authorisation, CORS (PR #7) | Security | [In Review — draft] |
| Login throttling (`LoginLimiter.Allow`) | Security | [Not Started] |
| Fix connection hang in `Gyms` / `Routes` | Bug | [Not Started] |
| Next.js, React 19, R3F 9 upgrade | Dependency | [Not Started] |
| CI + resolver tests | Tooling | [Not Started] |
| Phase 17: Routes a Climber Can Read — see roadmap | Phase | [Not Started] |
| Phase 18: One Real Wall — see roadmap | Phase | [Not Started] |
| Phase 19: Pilot-Ready — see roadmap | Phase | [Not Started] |
| Phase 20: Gym Pilot — see roadmap | Phase | [Not Started] |
| Phase 21: Climber Loop — see roadmap | Phase | [Not Started] |
| Phase 22: Gym Management — see roadmap | Phase | [Not Started] |
| Phase 23: Launch Polish — see roadmap | Phase | [Not Started] |
| Phase 24: Native Mobile — see roadmap | Phase | [Deferred] |
