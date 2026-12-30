-- ค่า SMTP ที่แอดมินตั้งจากหลังบ้าน แถวเดียว ถ้าไม่มีแถวใช้ค่าใน .env
-- password เข้ารหัสด้วยกุญแจที่มาจาก MEDIA_SECRET ดู src/lib/secret.ts
CREATE TABLE mail_settings (
  only_row     boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  host         text NOT NULL,
  port         integer NOT NULL,
  username     text NOT NULL,
  password     text NOT NULL,
  from_name    text NOT NULL,
  from_address text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
