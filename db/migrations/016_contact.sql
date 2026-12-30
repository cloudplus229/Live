-- อีเมลและเบอร์โทรของสมาชิก ว่างได้ เพราะคนที่สมัครก่อนหน้านี้และแอปรุ่นเก่าไม่ได้ส่งมา
-- email เก็บเป็นตัวพิมพ์เล็ก phone เก็บแบบ +66812345678
ALTER TABLE users
  ADD COLUMN email             text,
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN phone             text,
  ADD CONSTRAINT users_verified_has_email CHECK (email_verified_at IS NULL OR email IS NOT NULL);
-- ห้ามซ้ำเฉพาะที่ยืนยันแล้ว ไม่อย่างนั้นใครก็พิมพ์อีเมลของคนอื่นเพื่อกันไม่ให้เจ้าของใช้ได้
CREATE UNIQUE INDEX users_verified_email_key ON users (email) WHERE email_verified_at IS NOT NULL;

ALTER TABLE app_settings ADD COLUMN verify_email boolean NOT NULL DEFAULT false;

-- รหัสที่ส่งไปทางอีเมล user_id ว่างคือกำลังสมัคร
CREATE TABLE email_codes (
  id         uuid PRIMARY KEY,
  email      text NOT NULL,
  user_id    uuid REFERENCES users ON DELETE CASCADE,
  code_hash  text NOT NULL,
  attempts   integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
CREATE INDEX email_codes_expires_idx ON email_codes (expires_at);
