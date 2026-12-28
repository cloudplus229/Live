CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL,
  display_name  text NOT NULL,
  password_hash text NOT NULL,
  birth_date    date NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE rooms (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id      uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title        text NOT NULL,
  category     text NOT NULL,
  status       text NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing', 'live', 'ended')),
  -- online และ viewers มาจาก MediaMTX ปรับทุกไม่กี่วินาทีโดย src/lib/sync.ts
  online       boolean NOT NULL DEFAULT false,
  viewers      integer NOT NULL DEFAULT 0,
  peak_viewers integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  started_at   timestamptz,
  last_seen_at timestamptz,
  ended_at     timestamptz
);
-- หนึ่งคนไลฟ์ได้ครั้งละหนึ่งห้อง
CREATE UNIQUE INDEX rooms_one_live_per_host ON rooms (host_id) WHERE status = 'live';
CREATE INDEX rooms_live_idx ON rooms (viewers DESC, started_at DESC) WHERE status = 'live';
