-- true คือรูปที่ผู้ไลฟ์เลือกเอง ภาพจากกล้องจะไม่เขียนทับ
ALTER TABLE room_covers ADD COLUMN custom boolean NOT NULL DEFAULT false;
