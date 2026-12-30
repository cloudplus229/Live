-- คนที่เห็นไลฟ์เด่นบนหน้าแรก ยังไม่ได้เข้าห้อง src/lib/sync.ts จึงไม่นับเป็นผู้ชม
-- id คือ session ของ MediaMTX หายได้ถ้าฐานข้อมูลล่ม จึงไม่ต้องเขียน WAL
CREATE UNLOGGED TABLE peeks (
  id         text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX peeks_created_idx ON peeks (created_at);
