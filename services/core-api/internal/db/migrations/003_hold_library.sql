-- Hold library: holds are physical objects a gym owns, not abstract markers.
--   hold_designs   — a 3D model of a hold shape (generated or uploaded)
--   hold_inventory — how many of a design, in a given colour, a gym owns
--   placed_holds   — one inventory hold mounted on a wall as part of a route
-- Supersedes the old `holds` table (typed start/hand/foot/finish markers).
-- The API no longer reads `holds`; 004_drop_legacy_holds.sql removes it.

CREATE TABLE IF NOT EXISTS hold_designs (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id     UUID REFERENCES gyms(id) ON DELETE CASCADE, -- NULL = shared starter catalogue
    name       TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('jug', 'crimp', 'sloper', 'pinch', 'pocket', 'volume')),
    size       TEXT NOT NULL CHECK (size IN ('xs', 's', 'm', 'l', 'xl')),
    model_url  TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hold_inventory (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id     UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    design_id  UUID NOT NULL REFERENCES hold_designs(id) ON DELETE CASCADE,
    color      TEXT NOT NULL,           -- hex, e.g. #22c55e
    color_name TEXT NOT NULL,
    quantity   INT  NOT NULL CHECK (quantity >= 0),
    UNIQUE (gym_id, design_id, color)
);

CREATE TABLE IF NOT EXISTS placed_holds (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route_id     UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    inventory_id UUID NOT NULL REFERENCES hold_inventory(id) ON DELETE RESTRICT,
    -- Mount point on the wall mesh and the wall's surface normal there.
    x  DOUBLE PRECISION NOT NULL, y  DOUBLE PRECISION NOT NULL, z  DOUBLE PRECISION NOT NULL,
    nx DOUBLE PRECISION NOT NULL, ny DOUBLE PRECISION NOT NULL, nz DOUBLE PRECISION NOT NULL,
    -- Spin around the surface normal, radians.
    rotation   DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS placed_holds_route_idx     ON placed_holds (route_id);
CREATE INDEX IF NOT EXISTS placed_holds_inventory_idx ON placed_holds (inventory_id);
