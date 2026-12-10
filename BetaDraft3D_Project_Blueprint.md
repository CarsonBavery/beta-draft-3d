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
> **⚑ After Phase 15 — One-Time Full Project Re-read**
> Before starting Phase 16, perform a full read of every source file in the monorepo to reconcile the blueprint's mental model with actual code state. This re-read happens **once** at this checkpoint; do not repeat it unless explicitly requested in a future session.
---

### Phase 16 — Real Auth (Registration + bcrypt)
Replace the dev-password shortcut with production-ready credential management.
- DB: add `password_hash TEXT NOT NULL DEFAULT ''` to `users`; migration `003_user_password.sql`
- Go: add `golang.org/x/crypto/bcrypt` dependency
- `POST /auth/register` endpoint — validates email uniqueness, hashes password with bcrypt cost 12, creates user, sets JWT cookie; returns `{ userId, email }`
- `POST /auth/login` updated to use `bcrypt.CompareHashAndPassword` instead of `DEV_PASSWORD` env var check; `DEV_PASSWORD` fallback removed
- `/register` page — form: display name, email, password, confirm password; client-side validation (matching passwords, min 8 chars); success → redirect to `/gyms`
- AppNav "Sign In" pill adds "Sign Up →" secondary link for logged-out visitors
- Seed users get a hashed version of `betadraft_dev` as their password (re-runnable migration adds it only if `password_hash = ''`)
- **Dependency:** Phase 13 (AppNav for Sign Up entry point). Observable: working sign-up page; login no longer accepts arbitrary passwords.

### Phase 17 — Public Route Viewer & Sharing
The 3D render IS the shareable artifact — no photos, no flat images. A URL opens directly into the interactive 3D view.
- `/gyms/[gymId]/walls/[wallId]/routes/[routeId]` — auth cookie no longer required to view; tick logging still requires login
- `route(id)` GraphQL resolver joins `users` table to return `setter { displayName }` (`Setter` type with `displayName: String!`)
- Route info panel (overlaid on the 3D view) shows setter display name and formatted set date
- QR code component (`<QRCode url={string} />`) — pure JS `<canvas>` renderer, no external lib; QR encodes the route's full URL so scanning it opens the 3D view directly on any device
- "Copy link" button (`navigator.clipboard.writeText`) — ✓ flash for 2 s; the copied URL opens the interactive viewer
- **Dependency:** Phase 15 (wall-scoped route URLs), Phase 16 (displayName from real accounts). Observable: scannable QR on every route; no login needed to view the 3D wall.

### Phase 18 — User Profile + Tick History
Climbers can track their progress and see their grade progression over time.
- `/profile` page (auth-gated) — displays: avatar initials circle, display name, email, member-since date
- Edit display name: inline form on profile page → `updateUser(displayName)` mutation + resolver (`UPDATE users SET display_name = $1 WHERE id = $2`)
- Tick history table: paginated (20 per page), columns: route name (linked), gym, grade badge, date, attempts
- Grade histogram: inline SVG bar chart — one bar per V-grade in the user's tick history, height proportional to send count
- First-send per grade: small timeline list below the histogram ("First V3: Jan 12 · First V5: Mar 4")
- **Dependency:** Phase 16 (real user accounts), Phase 10 (ticks in DB). Observable: full profile page with stats.

### Phase 19 — Setter Dashboard + Gym Management
Setters get a management hub; multi-setter gyms are explicitly modelled.
- DB: `gym_setters` join table — `gym_id UUID, user_id UUID, role TEXT CHECK (role IN ('owner','setter'))`, unique on `(gym_id, user_id)`; migration `004_gym_setters.sql`; seed data assigns seed setter as owner of Vertical World
- Go API: `gymRole(gymId: ID!): String` query — returns the calling user's role at a gym (null if not a setter); `inviteSetter(gymId: ID!, email: String!): Boolean!` mutation (owner only) — looks up user by email and inserts into `gym_setters`
- `/gyms/[gymId]/dashboard` (setter-only, auth + role gated) — route count by grade (SVG bar chart), active/archived summary cards, recent activity feed (last 10 route creates/archives)
- Setter nav: when a logged-in setter visits `/gyms/[gymId]`, a "Dashboard →" tab appears in the gym detail header
- `authContextMiddleware` already injects JWT claims; resolvers read `auth.UserFromContext` to verify gym membership before write operations
- **Dependency:** Phase 16 (real accounts), Phase 15 (gym-scoped URLs). Observable: dashboard with charts; setter-only tab on gym pages.

### Phase 20 — Isolated 3D Route View
A distraction-free, full-screen 3D view dedicated to a single route — the platform's primary viewing surface, replacing the concept of route photos entirely.
- `/gyms/[gymId]/walls/[wallId]/routes/[routeId]/view` — dedicated clean-view page: full-screen R3F canvas, no panel overlay, no nav bar; only the selected route's holds rendered on the wall mesh
- Camera auto-positions on load: computes the bounding box centroid of the route's holds and positions the camera to frame them at a comfortable distance with a slight upward angle
- Minimal floating chrome: route name + grade badge pinned top-left (semi-transparent); back-arrow top-right; hold-type colour legend bottom-left — all fade after 3 s of inactivity, reappear on mouse/touch
- Hold type filter toggle: small pill row (Start · Hand · Foot · Finish) — tap to show/hide hold types independently
- "View in 3D" button on the route detail info panel navigates to this page; same URL is the QR code target from Phase 17
- OrbitControls remain fully active (orbit, zoom, pan); double-tap/double-click resets to the auto-frame position
- **Dependency:** Phase 15 (wall-scoped route URLs + wall meshes), Phase 14 (WallViewer `readOnly` prop). Observable: clean immersive 3D route view; scannable QR opens it directly.

### Phase 21 — Performance & Production Polish
Harden the frontend for real users: graceful errors, smooth loading, lean bundle.
- Error boundary component wrapping `<WallViewer>` — catches Three.js / WebGL crashes; shows a "3D view unavailable" fallback card with a reload button
- Loading skeletons for `/gyms`, `/gyms/[id]`, and route list/detail — CSS pulse animation (`@keyframes pulse`), no lib, matches actual layout dimensions to eliminate layout shift
- Optimistic UI for tick logging — tick appears immediately in the UI and reverts with an error toast if the mutation fails
- Proper `not-found.tsx` and `error.tsx` pages (Next.js 14 App Router conventions) with consistent dark-theme styling and "Back to Gyms" link
- `next build` + `@next/bundle-analyzer` pass; identify and lazy-load any JS chunks > 200 kB (primary target: Three.js / R3F, which should already be dynamic-imported)
- **Dependency:** All prior web phases. Observable: smooth loading states; no blank screens on error.

### Phase 22 — Mobile App (Expo)  *(deferred)*
Delayed until web app is fully production-ready (all Phases 13–21 complete).
- Wire up Expo entry point (`apps/mobile/src/`) with `expo-router` v3
- Tab navigator: Find a Gym, My Ticks, Profile
- Route list screen + route detail screen using shared `@betadraft3d/api-client` and `@betadraft3d/types`
- Read-only WallViewer via `expo-gl` + `@react-three/fiber` native renderer
- Auth flow: login + register screens matching the web design language
- **Dependency:** Phases 8 + 10 + 16 + full web feature parity.

---

## 4. Context Ledger — Status Matrix

**Last Structural Change:** 2026-07-23 — Phase 15 complete. Gym Finder + Wall-Scoped Routes. `schema.graphql`: `Gym.city: String!`, `Wall.routeCount: Int!`, `Route.wallId: ID!`, `CreateRouteInput.wallId: ID!`, `wall(id: ID!): Wall` query added, `routes(gymId: ID, wallId: ID)` both args now nullable. DB migrations `002_gym_city.sql` + `002b_route_wall.sql` applied. `seed.sql` updated with `city='Seattle'` and `wall_id` on routes. Go resolvers: `routeColumns` gains `wall_id::text`, `scanRoute` scans `WallID`, `wallsForGym` adds `routeCount` subquery, `Gyms`/`Gym` scan `city`, new `Wall` resolver with routeCount, `Routes` updated to accept nullable `gymID *string` / `wallID *string`. `resolvers_helpers.go`: `wallsForGym` updated with routeCount scalar subquery. Frontend: `AppNav.tsx` "Routes" link → "Find a Gym" → `/gyms`; `DevHUD.tsx` replaces `DEV_GYM_ID` + `MESH_QUERY` with `GYMS_QUERY` + `availableWalls`/`selectedWallId` state; `SetterPanel.tsx` adds `walls`/`selectedWallId`/`onWallChange` props + wall selector `<select>`; `routes/page.tsx` → `redirect('/gyms')`; `routes/[id]/page.tsx` adds `wallId` to ROUTE_QUERY. New pages: `gyms/page.tsx` (gym card grid), `gyms/[gymId]/page.tsx` (wall cards with routeCount), `gyms/[gymId]/walls/[wallId]/page.tsx` (flex layout: full-screen WallViewer + right panel with route list, clicking a route highlights its holds), `gyms/[gymId]/walls/[wallId]/routes/[routeId]/page.tsx` (full route detail: tick logging + setter edit/archive controls + wall context breadcrumbs). Next: Phase 16 — Real Auth. Hold visualization enhanced. `HoldMarker.tsx`: wraps sphere in `<group>`, adds `index: number` + `onClick?: () => void` props; renders `<Text>` (drei/troika-three-text) at `[0, 0.14, 0]` above the sphere showing the 1-based sequence number; always `stopPropagation` on click so hold clicks never fire the wall placement handler. `WallViewer.tsx`: adds `readOnly?: boolean` prop — when true, wall click handlers are suppressed and hold clicks open the info card instead; renders `<Line>` (drei) connecting holds in placement order (`color="#94a3b8"`, `lineWidth=1.5`); wraps Canvas in a `position:relative` div so the DOM info card overlay can be absolutely positioned; `selectedHold` state drives a bottom-left card showing hold index, type (with colour dot), and XYZ coordinates; `FONT` token imported from `theme.ts`. `DevHUD.tsx`: changed from `onHoldPlaced={interactive ? fn : undefined}` to `readOnly={!interactive}`. `routes/[id]/page.tsx`: added `readOnly` prop to WallViewer. Next: Phase 15 — Gym Finder + Wall-Scoped Routes.

**Last Structural Change (prev):** 2026-07-09 — Phase 13 complete. App shell established. `src/app/theme.ts`: `NAV_H=48`, `COLORS`, `FONT`, `RADIUS` token constants. `src/app/hooks/useAuth.ts`: module-level cached auth hook (`useAuth()` + `invalidateAuth()`) — single `/api/auth/me` fetch shared across all mounted components. `src/app/components/AppNav.tsx`: sticky top bar with BetaDraft3D logo (links to `/`), Routes nav link (active state via `usePathname`), auth state pill (email + Sign out when logged in; Sign In button when logged out); returns null on `/login`/`/register` so auth pages render full-screen without nav. `layout.tsx` updated to render `<AppNav>` globally. `globals.css`: removed `overflow: hidden` — pages now scroll normally. `WallViewer.tsx` canvas changed from `height: 100vh` to `height: 100%` — container controls height. `DevHUD.tsx` container changed to `height: calc(100vh - 48px)` and uses `useAuth()` + `invalidateAuth()` instead of a local auth fetch. `routes/[id]/page.tsx` likewise uses `useAuth()`, heights adjusted to `calc(100vh - 48px)`. `login/page.tsx` calls `invalidateAuth()` on successful login so AppNav updates immediately on navigation. `SetterPanel.tsx` import of `AuthUser` updated from `./DevHUD` → `../hooks/useAuth`. Next: Phase 14 — Hold Visualization Enhancement.
**Blockers:** None.

### Pull Request Process
After each phase completes, a GitHub PR description is provided as a text response alongside the normal summary. No PR files are stored in the repository.

### Known Quirks
- `npm install` requires `--legacy-peer-deps` — Expo's react-navigation packages have unresolved peer dep conflicts with react-native-screens under npm (pnpm resolves this automatically).
- All workspace cross-references use `"*"` (plain semver), **not** `"workspace:*"` — the latter is pnpm-only and breaks npm install.
- Workspace packages (`packages/*`) ship raw TypeScript source (`"main": "./src/index.ts"`). Next.js transpiles them via `transpilePackages` in `next.config.js`; standalone `tsc` builds use each package's own `tsconfig.json`.
- **PostgreSQL 16** runs as Windows service `postgresql-x64-16`. `psql` is at `C:\Program Files\PostgreSQL\16\bin\psql.exe` (not on PATH). Use `$env:PGPASSWORD = "betadraft_dev"` before invoking it. Default `DATABASE_URL`: `postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable`. To re-apply schema: `psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/schema.sql`. Seed: same command with `seed.sql`.
- gqlgen was upgraded from v0.17.49 → v0.17.93 on first use — `golang.org/x/tools@v0.22.0` (bundled with .49) has an `invalid array length` compile error under Go 1.26. Pin gqlgen at v0.17.93 or higher.
- To regenerate GraphQL boilerplate after schema changes: `cd services/core-api && go run github.com/99designs/gqlgen generate`.
- **JWT secret sync:** `BETADRAFT_JWT_SECRET` must match between Go API and Next.js middleware. Both default to `betadraft_dev_secret_change_in_production_now!!`. In production, set via environment config on both services.
- **Post-Phase 15 re-read (one time):** Before Phase 16 (Real Auth), do a full source re-read to reconcile blueprint with code state. This is a single scheduled checkpoint — do not repeat unless explicitly requested.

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
| Hold sequence number `<Text>` sprite on each HoldMarker | Feature | [Completed] |
| Route path `<Line>` (drei) connecting holds in order | Feature | [Completed] |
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
| **⬆ ONE-TIME RE-READ after Phase 15 before Phase 16** | Checkpoint | [Not Started] |
| **— Phase 16: Real Auth (Registration + bcrypt) —** | | |
| DB `password_hash TEXT` on users; migration `003_user_password.sql` | Schema | [Not Started] |
| `golang.org/x/crypto/bcrypt` added to `go.mod` | Dependency | [Not Started] |
| `POST /auth/register` endpoint | Route | [Not Started] |
| `POST /auth/login` updated to bcrypt comparison | Feature | [Not Started] |
| `/register` page — display name, email, password form | Page | [Not Started] |
| AppNav "Sign Up →" link for logged-out users | UI | [Not Started] |
| **— Phase 17: Public Route Viewer & Sharing —** | | |
| Wall-scoped route URL — no auth required to view | Feature | [Not Started] |
| `route(id)` resolver joins users → `setter { displayName }` | Resolver | [Not Started] |
| Route info panel: setter display name + formatted date | UI | [Not Started] |
| `<QRCode>` — pure JS canvas renderer; encodes 3D view URL | Feature | [Not Started] |
| "Copy link" button (navigator.clipboard + ✓ flash) | UI | [Not Started] |
| **— Phase 18: User Profile + Tick History —** | | |
| `/profile` page — avatar initials, name, email, member since | Page | [Not Started] |
| Edit display name form → `updateUser` mutation + resolver | Feature | [Not Started] |
| Tick history table — paginated 20/page, linked route names | UI | [Not Started] |
| Grade histogram — inline SVG bar chart (send count per V-grade) | UI | [Not Started] |
| First-send timeline per grade | UI | [Not Started] |
| **— Phase 19: Setter Dashboard + Gym Management —** | | |
| DB `gym_setters` join table; migration `004_gym_setters.sql` | Schema | [Not Started] |
| `gymRole(gymId)` query + `inviteSetter(gymId, email)` mutation | Schema | [Not Started] |
| `/gyms/[gymId]/dashboard` — grade bar chart, summary cards, activity feed | Page | [Not Started] |
| "Dashboard →" tab on gym detail for authenticated setters | UI | [Not Started] |
| **— Phase 20: Isolated 3D Route View —** | | |
| `/…/routes/[routeId]/view` — full-screen clean 3D view page | Page | [Not Started] |
| Camera auto-frame: bounding box centroid of route holds | Feature | [Not Started] |
| Fade-out chrome (name, grade, legend) after 3 s inactivity | UI | [Not Started] |
| Hold type filter toggles (Start / Hand / Foot / Finish pills) | UI | [Not Started] |
| Double-click/tap to reset camera to auto-frame position | Feature | [Not Started] |
| "View in 3D" button on route detail panel → navigates to view page | UI | [Not Started] |
| **— Phase 21: Performance & Production Polish —** | | |
| Error boundary wrapping `<WallViewer>` | Feature | [Not Started] |
| Loading skeletons for gym list, gym detail, route list, route detail | UI | [Not Started] |
| Optimistic UI for tick logging (instant feedback + revert on error) | Feature | [Not Started] |
| `not-found.tsx` + `error.tsx` App Router pages | Pages | [Not Started] |
| Bundle analysis (`@next/bundle-analyzer`); lazy-load chunks > 200 kB | Perf | [Not Started] |
| **— Phase 22: Mobile App (deferred) —** | | |
| `apps/mobile/src/` expo-router v3 entry + tab navigator | Expo App | [Not Started] |
| Route list + detail screens using shared `api-client`/`types` | Feature | [Not Started] |
| Read-only WallViewer via `expo-gl` + R3F native | Feature | [Not Started] |
| Auth screens (login + register) | Feature | [Not Started] |