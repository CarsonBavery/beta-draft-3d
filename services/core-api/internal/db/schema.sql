CREATE TABLE IF NOT EXISTS users (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email        TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS holds (
    id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    type     TEXT NOT NULL CHECK (type IN ('start', 'hand', 'foot', 'finish')),
    color    TEXT NOT NULL,
    x        DOUBLE PRECISION NOT NULL,
    y        DOUBLE PRECISION NOT NULL,
    z        DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS ticks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id),
    route_id     UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
    attempts     INT NOT NULL DEFAULT 1,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
