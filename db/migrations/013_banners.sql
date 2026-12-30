-- แบนเนอร์บนหน้าแรกของโทรศัพท์ แอดมินเพิ่มและลบที่ /admin/banners ถ้าไม่มีสักแถวหน้าเว็บใช้แบนเนอร์ในตัว
CREATE TABLE banners (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- ข้อความบนภาพ สำหรับคนที่ใช้โปรแกรมอ่านหน้าจอ
  title      text NOT NULL,
  link       text,
  image      bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
