-- ของขวัญเพิ่มให้มีราคาตั้งแต่ 1 ถึง 6,999 เหรียญ ชิ้นเดิมและที่แอดมินแก้ไว้ไม่ถูกแตะ
INSERT INTO gifts (id, name, price, effect, image, animation)
SELECT id, name, price, effect, '/gifts/' || id || '.webp', '/gifts/' || id || '-loop.webp'
FROM (VALUES
  ('lollipop', 'อมยิ้ม', 2, 'float'),
  ('heart', 'หัวใจ', 5, 'float'),
  ('star', 'ดาวยิ้ม', 8, 'float'),
  ('icecream', 'ไอศกรีม', 15, 'float'),
  ('donut', 'โดนัท', 30, 'float'),
  ('durian', 'ทุเรียน', 40, 'float'),
  ('giftbox', 'กล่องของขวัญ', 80, 'float'),
  ('cake', 'เค้ก', 150, 'spotlight'),
  ('bear', 'ตุ๊กตาหมี', 200, 'spotlight'),
  ('trophy', 'ถ้วยแชมป์', 400, 'spotlight'),
  ('ring', 'แหวนเพชร', 700, 'spotlight'),
  ('chest', 'หีบสมบัติ', 900, 'spotlight'),
  ('ufo', 'ยูเอฟโอ', 1200, 'spotlight'),
  ('elephant', 'ช้างทอง', 1500, 'spotlight'),
  ('car', 'รถสปอร์ต', 2000, 'drive'),
  ('helicopter', 'เฮลิคอปเตอร์', 2500, 'drive'),
  ('yacht', 'เรือยอชต์', 3000, 'drive'),
  ('island', 'เกาะสวรรค์', 3500, 'spotlight'),
  ('castle', 'ปราสาท', 4000, 'spotlight'),
  ('jet', 'เครื่องบินเจ็ต', 5000, 'drive'),
  ('throne', 'บัลลังก์ทอง', 6000, 'spotlight'),
  ('universe', 'จักรวาล', 6999, 'spotlight')
) AS more (id, name, price, effect)
ON CONFLICT (id) DO NOTHING;
