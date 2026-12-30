-- หน้าภาพรวมของหลังบ้านอ่านเฉพาะช่วงวันที่เลือก
CREATE INDEX gift_sends_created_idx ON gift_sends (created_at);
CREATE INDEX rooms_started_idx ON rooms (started_at);
CREATE INDEX users_created_idx ON users (created_at);
