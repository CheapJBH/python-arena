ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_report_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS users_last_seen_idx ON users(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS matches_created_idx ON matches(created_at DESC);
