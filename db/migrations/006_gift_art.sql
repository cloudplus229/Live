-- ภาพของขวัญเป็นที่อยู่ไฟล์ จึงเพิ่มของขวัญใหม่ได้โดยไม่ต้องแก้โค้ด ไฟล์ที่มากับระบบอยู่ใน public/gifts
ALTER TABLE gifts
  -- ภาพนิ่งพื้นโปร่งใส รูปสี่เหลี่ยมจัตุรัส
  ADD COLUMN image     text,
  -- ภาพเคลื่อนไหวแบบวน ใช้ในเอฟเฟกต์ ถ้าว่างใช้ image แทน
  ADD COLUMN animation text,
  ADD COLUMN effect    text NOT NULL DEFAULT 'float' CHECK (effect IN ('float', 'spotlight', 'drive', 'launch'));
UPDATE gifts SET image = '/gifts/' || id || '.webp', animation = '/gifts/' || id || '-loop.webp';
UPDATE gifts SET effect = 'spotlight' WHERE id IN ('mic', 'crown');
UPDATE gifts SET effect = 'drive' WHERE id = 'tuktuk';
UPDATE gifts SET effect = 'launch' WHERE id = 'rocket';
ALTER TABLE gifts ALTER COLUMN image SET NOT NULL;
