-- สมาชิกที่สมัครด้วย Google ไม่มีรหัสผ่าน google_sub คือรหัสประจำบัญชี Google ซึ่งไม่เปลี่ยนแม้เปลี่ยนอีเมล
ALTER TABLE users
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD COLUMN google_sub text CONSTRAINT users_google_sub_key UNIQUE,
  ADD CONSTRAINT users_can_sign_in CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL);
