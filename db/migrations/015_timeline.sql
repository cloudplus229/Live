-- โพสต์ใน Timeline ต้องมีข้อความหรือรูปอย่างน้อยหนึ่งอย่าง
CREATE TABLE posts (
  seq        bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  body       text NOT NULL,
  image      bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (body <> '' OR image IS NOT NULL)
);
CREATE INDEX posts_user_idx ON posts (user_id);
