CREATE TABLE IF NOT EXISTS users (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email        TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT, -- bcrypt; NULL = cannot sign in
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS gyms (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT NOT NULL,
    city       TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS walls (
    id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id   UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    name     TEXT NOT NULL,
    mesh_url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routes (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gym_id     UUID NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    wall_id    UUID NOT NULL REFERENCES walls(id) ON DELETE CASCADE,
    setter_id  UUID NOT NULL REFERENCES users(id),
    name       TEXT NOT NULL,
    grade      TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    color      TEXT NOT NULL,
    color_name TEXT NOT NULL,
    quantity   INT  NOT NULL CHECK (quantity >= 0),
    UNIQUE (gym_id, design_id, color)
);

CREATE TABLE IF NOT EXISTS placed_holds (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route_id     UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    inventory_id UUID NOT NULL REFERENCES hold_inventory(id) ON DELETE RESTRICT,
    x  DOUBLE PRECISION NOT NULL, y  DOUBLE PRECISION NOT NULL, z  DOUBLE PRECISION NOT NULL,
    nx DOUBLE PRECISION NOT NULL, ny DOUBLE PRECISION NOT NULL, nz DOUBLE PRECISION NOT NULL,
    rotation   DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS placed_holds_route_idx     ON placed_holds (route_id);
CREATE INDEX IF NOT EXISTS placed_holds_inventory_idx ON placed_holds (inventory_id);

CREATE TABLE IF NOT EXISTS ticks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id),
    route_id     UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    attempts     INT NOT NULL DEFAULT 1,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
