CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL,
  username_lower text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'STUDENT' CHECK (role IN ('STUDENT', 'TEACHER', 'ADMIN')),
  python_level smallint NOT NULL DEFAULT 1 CHECK (python_level BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS robots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_lower text NOT NULL UNIQUE,
  chassis text NOT NULL CHECK (chassis IN ('SCOUT', 'TANK', 'ASSAULT', 'ARTILLERY')),
  draft_code text NOT NULL DEFAULT '',
  draft_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS robots_owner_idx ON robots(owner_id);

CREATE TABLE IF NOT EXISTS robot_configs (
  robot_id uuid PRIMARY KEY REFERENCES robots(id) ON DELETE CASCADE,
  loadout jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS robot_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  robot_id uuid NOT NULL REFERENCES robots(id) ON DELETE CASCADE,
  seq integer NOT NULL,
  version_text text NOT NULL,
  code text NOT NULL,
  config jsonb NOT NULL,
  code_hash text NOT NULL,
  note text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (robot_id, seq)
);
CREATE INDEX IF NOT EXISTS robot_versions_robot_idx ON robot_versions(robot_id, seq DESC);

CREATE TABLE IF NOT EXISTS matchmaking_stats (
  robot_id uuid PRIMARY KEY REFERENCES robots(id) ON DELETE CASCADE,
  rating numeric(6,2) NOT NULL DEFAULT 1000,
  kd numeric(6,3) NOT NULL DEFAULT 0,
  kills integer NOT NULL DEFAULT 0,
  deaths integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  draws integer NOT NULL DEFAULT 0,
  matches integer NOT NULL DEFAULT 0,
  provisional boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  map_name text NOT NULL,
  is_ranked boolean NOT NULL DEFAULT true,
  seed integer NOT NULL,
  engine_version text NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  duration_ms integer NOT NULL,
  winner_robot_id uuid REFERENCES robots(id) ON DELETE SET NULL,
  outcome text NOT NULL CHECK (outcome IN ('RED', 'BLUE', 'DRAW', 'TIMEOUT_RED', 'TIMEOUT_BLUE', 'TIMEOUT_DRAW')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS matches_created_idx ON matches(created_at DESC);

CREATE TABLE IF NOT EXISTS match_participants (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  robot_id uuid NOT NULL REFERENCES robots(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES robot_versions(id) ON DELETE RESTRICT,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('RED', 'BLUE', 'SOLO')),
  robot_name text NOT NULL,
  version_text text NOT NULL,
  hp_left numeric(8,2) NOT NULL,
  hp_max numeric(8,2) NOT NULL,
  damage_dealt numeric(8,2) NOT NULL,
  kills integer NOT NULL DEFAULT 0,
  deaths integer NOT NULL DEFAULT 0,
  survived boolean NOT NULL DEFAULT false,
  kd_before numeric(6,3) NOT NULL DEFAULT 0,
  kd_after numeric(6,3) NOT NULL DEFAULT 0,
  snapshot jsonb NOT NULL,
  PRIMARY KEY (match_id, robot_id)
);
CREATE INDEX IF NOT EXISTS participants_author_idx ON match_participants(author_id, match_id);

CREATE TABLE IF NOT EXISTS match_events (
  id bigserial PRIMARY KEY,
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  tick integer NOT NULL,
  kind text NOT NULL,
  payload jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS match_events_match_idx ON match_events(match_id, tick);

CREATE TABLE IF NOT EXISTS replays (
  match_id uuid PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
  seed integer NOT NULL,
  engine_version text NOT NULL,
  map_name text NOT NULL,
  duration_ms integer NOT NULL,
  events jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_bots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  robot_id uuid NOT NULL UNIQUE REFERENCES robots(id) ON DELETE CASCADE,
  name text NOT NULL UNIQUE,
  rating numeric(6,2) NOT NULL DEFAULT 1000,
  kd numeric(6,3) NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS learning_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL,
  mastery smallint NOT NULL DEFAULT 0 CHECK (mastery BETWEEN 0 AND 100),
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS code_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  robot_id uuid NOT NULL REFERENCES robots(id) ON DELETE CASCADE,
  version_id uuid REFERENCES robot_versions(id) ON DELETE SET NULL,
  code text NOT NULL,
  errors integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS code_submissions_user_idx ON code_submissions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  join_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS class_members (
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  knowledge_points text[] NOT NULL DEFAULT '{}',
  due_at timestamptz,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assignments_class_idx ON assignments(class_id);

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES robot_versions(id) ON DELETE RESTRICT,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assignment_id, student_id)
);
