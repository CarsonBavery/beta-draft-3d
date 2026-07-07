-- Phase 12: add status column to routes table.
-- Run once against the existing dev database:
--   psql -U postgres -h 127.0.0.1 -d betadraft3d -f services/core-api/internal/db/migrations/001_route_status.sql

ALTER TABLE routes
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
  CHECK (status IN ('draft', 'active', 'archived'));
