-- รูปโปรไฟล์ เก็บในฐานข้อมูลเพื่อให้เว็บทุกเครื่องเห็นรูปเดียวกัน hash คือ SHA-256 ของรูป ใช้เป็นที่อยู่รูป
CREATE TABLE user_avatars (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  hash    text NOT NULL,
  image   bytea NOT NULL
);
CREATE INDEX user_avatars_hash_idx ON user_avatars (hash);
