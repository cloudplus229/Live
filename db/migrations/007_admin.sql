-- ระบบหลังบ้าน สิทธิ์แอดมินให้ด้วย scripts/admin.mjs เท่านั้น
ALTER TABLE users
  ADD COLUMN is_admin  boolean NOT NULL DEFAULT false,
  ADD COLUMN can_host  boolean NOT NULL DEFAULT true,
  ADD COLUMN banned_at timestamptz;

-- แถวเดียว
CREATE TABLE app_settings (
  only_row           boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  new_users_can_host boolean NOT NULL DEFAULT true
);
INSERT INTO app_settings DEFAULT VALUES;

-- ทุกอย่างที่แอดมินทำ admin_id ว่างคือทำผ่านคำสั่งบนเซิร์ฟเวอร์
-- การเติมหรือหักเหรียญใช้ id เดียวกับ ledger_entries.transaction_id
CREATE TABLE admin_actions (
  seq        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id         uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  admin_id   uuid REFERENCES users,
  action     text NOT NULL,
  user_id    uuid REFERENCES users,
  gift_id    text REFERENCES gifts,
  detail     jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_actions_coins_idx ON admin_actions (seq) WHERE action = 'coins';

CREATE FUNCTION admin_actions_is_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin_actions แก้หรือลบไม่ได้';
END $$;
CREATE TRIGGER admin_actions_append_only BEFORE UPDATE OR DELETE ON admin_actions
  FOR EACH ROW EXECUTE FUNCTION admin_actions_is_append_only();

ALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_kind_check;
ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_kind_check CHECK (kind IN ('trial', 'gift', 'topup', 'deduct'));
CREATE INDEX ledger_topup_idx ON ledger_entries (kind) WHERE kind IN ('topup', 'deduct');

-- ภาพของขวัญที่แอดมินอัปโหลด อ้างถึงด้วยที่อยู่ /api/gifts/images/<hash> ใน gifts
CREATE TABLE gift_images (
  hash       text PRIMARY KEY,
  type       text NOT NULL,
  data       bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
