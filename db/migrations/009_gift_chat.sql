-- ข้อความในแชตที่ระบบสร้างเมื่อมีคนส่งของขวัญ ใช้ลำดับ id เดียวกับแชต จึงเรียงถูกเสมอ
ALTER TABLE chat_messages ADD COLUMN gift_send_id uuid UNIQUE REFERENCES gift_sends;
