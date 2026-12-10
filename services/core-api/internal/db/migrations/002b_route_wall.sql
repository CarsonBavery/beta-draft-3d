-- Phase 15: Add wall_id to routes (wall-scoped routes)
ALTER TABLE routes ADD COLUMN IF NOT EXISTS wall_id UUID REFERENCES walls(id) ON DELETE CASCADE;
-- Assign existing seed routes to the Main Slab wall
UPDATE routes SET wall_id = '00000000-0000-0000-0000-000000000020' WHERE wall_id IS NULL;
ALTER TABLE routes ALTER COLUMN wall_id SET NOT NULL;
