-- Seed data for local development. Safe to re-run.

-- Dev setter account. Password: betadraft_dev (bcrypt hash from cmd/hashpw).
-- Don't load this seed into a public deployment without changing it.
INSERT INTO users (id, email, display_name, password_hash) VALUES
  ('00000000-0000-0000-0000-000000000001', 'setter@verticalworld.com', 'Alex Setter',
   '$2a$12$vfevfYdWeIRfOvelR/WSQe76CwnKDjfuQaliAzQu0H2UJuxfD4Zlu')
ON CONFLICT (id) DO UPDATE SET password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash);

INSERT INTO gyms (id, name, city) VALUES
  ('00000000-0000-0000-0000-000000000010', 'Vertical World', 'Seattle')
ON CONFLICT (id) DO UPDATE SET city = EXCLUDED.city;

-- Wall meshes come from scripts/gen-walls.mjs until real scans replace them.
INSERT INTO walls (id, gym_id, name, mesh_url) VALUES
  ('00000000-0000-0000-0000-000000000020', '00000000-0000-0000-0000-000000000010', 'Main Slab',     '/walls/main-slab.glb'),
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000010', 'Overhang Cave', '/walls/overhang-cave.glb')
ON CONFLICT (id) DO UPDATE SET mesh_url = EXCLUDED.mesh_url;

INSERT INTO routes (id, gym_id, wall_id, setter_id, name, grade, created_at) VALUES
  ('00000000-0000-0000-0000-000000000030', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000020', '00000000-0000-0000-0000-000000000001', 'Green Slabs',     'V2', '2026-06-01T10:00:00Z'),
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000020', '00000000-0000-0000-0000-000000000001', 'Crimpy Traverse', 'V5', '2026-06-10T14:30:00Z'),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000001', 'Pink Roof',       'V4', '2026-06-20T18:00:00Z')
ON CONFLICT (id) DO UPDATE SET wall_id = EXCLUDED.wall_id;

-- ── Hold library ────────────────────────────────────────────────────────────
-- Starter catalogue (gym_id NULL). Models come from scripts/gen-holds.mjs.
-- IDs are md5-derived so re-running the seed is idempotent.

INSERT INTO hold_designs (id, gym_id, name, kind, size, model_url)
SELECT md5('design-' || slug)::uuid, NULL, name, kind, size, '/holds/' || slug || '.glb'
FROM (VALUES
  ('jug-bucket-m',    'Bucket',    'jug',    'm'),
  ('jug-handlebar-l', 'Handlebar', 'jug',    'l'),
  ('jug-chunk-s',     'Chunk',     'jug',    's'),
  ('crimp-razor-xs',  'Razor',     'crimp',  'xs'),
  ('crimp-ledge-s',   'Ledge',     'crimp',  's'),
  ('crimp-shelf-m',   'Shelf',     'crimp',  'm'),
  ('sloper-dome-l',   'Dome',      'sloper', 'l'),
  ('sloper-palm-m',   'Palm',      'sloper', 'm'),
  ('pinch-fin-m',     'Fin',       'pinch',  'm'),
  ('pinch-tooth-s',   'Tooth',     'pinch',  's'),
  ('pocket-mono-s',   'Mono',      'pocket', 's'),
  ('pocket-twofer-m', 'Twofer',    'pocket', 'm'),
  ('volume-ridge-xl', 'Ridge',     'volume', 'xl'),
  ('volume-wedge-l',  'Wedge',     'volume', 'l')
) AS d(slug, name, kind, size)
ON CONFLICT (id) DO NOTHING;

-- Vertical World's inventory: which designs it owns, in which colours, how many.
INSERT INTO hold_inventory (id, gym_id, design_id, color, color_name, quantity)
SELECT md5('inv-' || slug || '-' || color_name)::uuid,
       '00000000-0000-0000-0000-000000000010',
       md5('design-' || slug)::uuid,
       color, color_name, quantity
FROM (VALUES
  ('jug-bucket-m',    '#22c55e', 'Green',  12),
  ('jug-bucket-m',    '#3b82f6', 'Blue',    8),
  ('jug-bucket-m',    '#f97316', 'Orange', 10),
  ('jug-handlebar-l', '#22c55e', 'Green',   6),
  ('jug-handlebar-l', '#facc15', 'Yellow',  6),
  ('jug-chunk-s',     '#ec4899', 'Pink',   15),
  ('jug-chunk-s',     '#22c55e', 'Green',  10),
  ('crimp-razor-xs',  '#3b82f6', 'Blue',   20),
  ('crimp-razor-xs',  '#1f2937', 'Black',  20),
  ('crimp-ledge-s',   '#3b82f6', 'Blue',   14),
  ('crimp-ledge-s',   '#a855f7', 'Purple', 12),
  ('crimp-shelf-m',   '#ef4444', 'Red',    10),
  ('crimp-shelf-m',   '#3b82f6', 'Blue',    6),
  ('sloper-dome-l',   '#f3f4f6', 'White',   4),
  ('sloper-dome-l',   '#22c55e', 'Green',   3),
  ('sloper-palm-m',   '#facc15', 'Yellow',  8),
  ('sloper-palm-m',   '#a855f7', 'Purple',  6),
  ('pinch-fin-m',     '#3b82f6', 'Blue',    8),
  ('pinch-fin-m',     '#ef4444', 'Red',     8),
  ('pinch-tooth-s',   '#f97316', 'Orange', 10),
  ('pocket-mono-s',   '#1f2937', 'Black',   8),
  ('pocket-twofer-m', '#ec4899', 'Pink',    8),
  ('pocket-twofer-m', '#3b82f6', 'Blue',    6),
  ('volume-ridge-xl', '#f3f4f6', 'White',   2),
  ('volume-wedge-l',  '#1f2937', 'Black',   3),
  ('volume-wedge-l',  '#f3f4f6', 'White',   2)
) AS i(slug, color, color_name, quantity)
ON CONFLICT (id) DO NOTHING;

-- Holds mounted on the seed routes, on flat panels of the generated walls.
-- Each row gives the panel's angle (degrees past vertical: + overhangs toward
-- the climber, − slabs lean away) and the height its angle starts (kicker).
-- Position and surface normal follow from that:
--   z = tan(angle) · (y − kicker),   normal = (0, −sin(angle), cos(angle))
-- Panels (see scripts/gen-walls.mjs):
--   Main Slab      x −4.0..−1.6  20° slab        x 0.4..2.4  vertical
--   Overhang Cave  x −2.2.. 0.2  30° overhang, kicker 0.5 m
INSERT INTO placed_holds (id, route_id, inventory_id, x, y, z, nx, ny, nz, rotation)
SELECT md5('placed-' || route_id || '-' || n)::uuid,
       route_id::uuid,
       md5('inv-' || slug || '-' || color_name)::uuid,
       x, y, tan(radians(angle)) * (y - kicker),
       0, -sin(radians(angle)), cos(radians(angle)),
       rotation
FROM (VALUES
  -- Green Slabs (V2): big green jugs and a sloper up the 20° slab
  ('00000000-0000-0000-0000-000000000030', 1, 'jug-bucket-m',    'Green', -3.30, 0.45, -20, 0.0,  0.0),
  ('00000000-0000-0000-0000-000000000030', 2, 'jug-chunk-s',     'Green', -2.75, 0.95, -20, 0.0,  0.3),
  ('00000000-0000-0000-0000-000000000030', 3, 'jug-handlebar-l', 'Green', -3.20, 1.55, -20, 0.0, -0.2),
  ('00000000-0000-0000-0000-000000000030', 4, 'sloper-dome-l',   'Green', -2.55, 2.15, -20, 0.0,  0.0),
  ('00000000-0000-0000-0000-000000000030', 5, 'jug-bucket-m',    'Green', -3.05, 2.75, -20, 0.0,  0.4),
  ('00000000-0000-0000-0000-000000000030', 6, 'jug-chunk-s',     'Green', -2.40, 3.25, -20, 0.0, -0.5),
  ('00000000-0000-0000-0000-000000000030', 7, 'jug-handlebar-l', 'Green', -2.85, 3.85, -20, 0.0,  0.0),
  -- Crimpy Traverse (V5): small blue crimps and pinches moving right on the vertical
  ('00000000-0000-0000-0000-000000000031', 1, 'crimp-shelf-m',   'Blue',   0.60, 0.80,   0, 0.0,  0.0),
  ('00000000-0000-0000-0000-000000000031', 2, 'crimp-ledge-s',   'Blue',   0.85, 1.35,   0, 0.0,  0.2),
  ('00000000-0000-0000-0000-000000000031', 3, 'crimp-razor-xs',  'Blue',   1.15, 1.10,   0, 0.0, -0.1),
  ('00000000-0000-0000-0000-000000000031', 4, 'pinch-fin-m',     'Blue',   1.40, 1.65,   0, 0.0,  0.0),
  ('00000000-0000-0000-0000-000000000031', 5, 'crimp-ledge-s',   'Blue',   1.70, 1.40,   0, 0.0,  0.3),
  ('00000000-0000-0000-0000-000000000031', 6, 'crimp-razor-xs',  'Blue',   1.95, 1.95,   0, 0.0, -0.2),
  ('00000000-0000-0000-0000-000000000031', 7, 'pocket-twofer-m', 'Blue',   2.15, 2.55,   0, 0.0,  0.0),
  ('00000000-0000-0000-0000-000000000031', 8, 'jug-bucket-m',    'Blue',   1.85, 3.30,   0, 0.0,  0.0),
  -- Pink Roof (V4): pink jugs and pockets up the 30° overhang, around a volume
  ('00000000-0000-0000-0000-000000000032', 1, 'jug-chunk-s',     'Pink',  -1.60, 0.75,  30, 0.5,  0.0),
  ('00000000-0000-0000-0000-000000000032', 2, 'jug-chunk-s',     'Pink',  -1.10, 0.90,  30, 0.5,  0.4),
  ('00000000-0000-0000-0000-000000000032', 3, 'pocket-twofer-m', 'Pink',  -1.45, 1.60,  30, 0.5, -0.3),
  ('00000000-0000-0000-0000-000000000032', 4, 'volume-wedge-l',  'White', -0.95, 2.20,  30, 0.5,  0.2),
  ('00000000-0000-0000-0000-000000000032', 5, 'jug-chunk-s',     'Pink',  -0.45, 2.55,  30, 0.5,  0.6),
  ('00000000-0000-0000-0000-000000000032', 6, 'pocket-twofer-m', 'Pink',  -1.30, 3.10,  30, 0.5,  0.0),
  ('00000000-0000-0000-0000-000000000032', 7, 'jug-chunk-s',     'Pink',  -0.80, 3.75,  30, 0.5, -0.4)
) AS p(route_id, n, slug, color_name, x, y, angle, kicker, rotation)
ON CONFLICT (id) DO UPDATE
  SET x = EXCLUDED.x, y = EXCLUDED.y, z = EXCLUDED.z,
      nx = EXCLUDED.nx, ny = EXCLUDED.ny, nz = EXCLUDED.nz, rotation = EXCLUDED.rotation;
