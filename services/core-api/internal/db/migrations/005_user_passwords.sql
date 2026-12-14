-- Real per-user passwords replace the shared DEV_PASSWORD login.
-- A NULL hash means the account cannot sign in until a password is set
-- (generate one with: go run ./cmd/hashpw '<password>').
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Logins match emails case-insensitively, so two accounts may not differ only by case.
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
