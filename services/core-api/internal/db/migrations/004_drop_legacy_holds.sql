-- The legacy `holds` table (typed start/hand/foot/finish markers) was superseded
-- by placed_holds in 003_hold_library.sql and is no longer read by the API.
-- Its rows have no hold design or inventory item, so they can't be migrated.
DROP TABLE IF EXISTS holds;
