-- ภาพมาจากกล้องในเบราว์เซอร์ หรือจากโปรแกรม OBS
ALTER TABLE rooms
  ADD COLUMN source       text NOT NULL DEFAULT 'camera' CHECK (source IN ('camera', 'obs')),
  -- หน้าคนไลฟ์ปรับเวลานี้เรื่อย ๆ ระหว่างรอ OBS เมื่อ OBS ต่อเข้ามา ห้องจึงเริ่มไลฟ์
  ADD COLUMN obs_ready_at timestamptz,
  -- การดูภาพของตัวเองในหน้าคนไลฟ์ ไม่นับเป็นผู้ชม
  ADD COLUMN preview_id   text;

-- สตรีมคีย์คำนวณจากค่านี้ เพิ่มทีละหนึ่งเมื่อขอคีย์ใหม่ คีย์เก่าจึงใช้ไม่ได้
ALTER TABLE users ADD COLUMN stream_key_version integer NOT NULL DEFAULT 1;
