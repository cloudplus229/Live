CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  host_id     uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, host_id),
  CHECK (follower_id <> host_id)
);
CREATE INDEX follows_host_idx ON follows (host_id);

-- ภาพปกล่าสุดของห้องที่กำลังไลฟ์ ถ่ายจากกล้องผู้ไลฟ์ และลบเมื่อจบไลฟ์โดย src/lib/sync.ts
CREATE TABLE room_covers (
  room_id    uuid PRIMARY KEY REFERENCES rooms ON DELETE CASCADE,
  image      bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
