-- เครื่องวิดีโอทุกเครื่อง จัดการด้วย scripts/media.mjs
CREATE TABLE media_nodes (
  name     text PRIMARY KEY CHECK (name ~ '^[a-z0-9-]{1,30}$'),
  -- IP ในเครือข่ายภายใน ใช้ทั้งเรียก API และยืนยันว่าเครื่องที่มาดึงสัญญาณเป็นของเรา
  address  inet NOT NULL UNIQUE,
  -- จำนวนผู้ชมที่เน็ตของเครื่องรับไหว
  capacity integer NOT NULL DEFAULT 600 CHECK (capacity > 0),
  draining boolean NOT NULL DEFAULT false,
  -- สองค่านี้ปรับโดย src/lib/sync.ts
  load     integer NOT NULL DEFAULT 0,
  seen_at  timestamptz
);
INSERT INTO media_nodes (name, address) VALUES ('main', '127.0.0.1');

-- เครื่องที่ผู้ไลฟ์ส่งภาพเข้า เครื่องอื่นดึงต่อจากเครื่องนี้
ALTER TABLE rooms ADD COLUMN origin text REFERENCES media_nodes ON DELETE SET NULL;
UPDATE rooms SET origin = 'main' WHERE status = 'live';

-- แถวเดียว ล็อกไว้ระหว่างอัปเดตสถานะห้อง เพื่อให้เว็บทำงานนี้ทีละเครื่อง
CREATE TABLE sync_state (
  only_row    boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  last_run_at timestamptz NOT NULL DEFAULT '-infinity',
  last_ok_at  timestamptz NOT NULL DEFAULT '-infinity'
);
INSERT INTO sync_state DEFAULT VALUES;

-- หายได้ถ้าฐานข้อมูลล่ม จึงไม่ต้องเขียน WAL
CREATE UNLOGGED TABLE rate_limits (
  key      text PRIMARY KEY,
  count    integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE INDEX rate_limits_reset_idx ON rate_limits (reset_at);
