CREATE TABLE gifts (
  id     text PRIMARY KEY,
  name   text NOT NULL,
  price  integer NOT NULL CHECK (price > 0),
  active boolean NOT NULL DEFAULT true
);
INSERT INTO gifts (id, name, price) VALUES
  ('rose', 'กุหลาบ', 1), ('coffee', 'กาแฟเย็น', 10), ('mango', 'มะม่วง', 20), ('balloon', 'ลูกโป่ง', 50),
  ('mic', 'ไมค์ทอง', 100), ('crown', 'มงกุฎ', 300), ('tuktuk', 'ตุ๊กตุ๊ก', 500), ('rocket', 'จรวด', 1000);

-- ยอดคงเหลือ แก้ได้เฉพาะในธุรกรรมเดียวกับที่เขียน ledger_entries (src/lib/wallet.ts)
CREATE TABLE wallets (
  user_id       uuid PRIMARY KEY REFERENCES users,
  coins         bigint NOT NULL DEFAULT 0 CHECK (coins >= 0),
  diamonds      bigint NOT NULL DEFAULT 0 CHECK (diamonds >= 0),
  last_trial_at timestamptz
);

-- บัญชีคู่ ทุก transaction_id ต้องรวมกันได้ศูนย์ในแต่ละหน่วย user_id ว่างคือบัญชีของแพลตฟอร์ม
CREATE TABLE ledger_entries (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id uuid NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('trial', 'gift')),
  user_id        uuid REFERENCES users,
  currency       text NOT NULL CHECK (currency IN ('coin', 'diamond')),
  amount         bigint NOT NULL CHECK (amount <> 0),
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_user_idx ON ledger_entries (user_id, id);

CREATE FUNCTION ledger_is_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries แก้หรือลบไม่ได้ ให้เพิ่มรายการกลับแทน';
END $$;
CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_is_append_only();

CREATE TABLE gift_sends (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id         uuid NOT NULL REFERENCES rooms,
  sender_id       uuid NOT NULL REFERENCES users,
  receiver_id     uuid NOT NULL REFERENCES users,
  gift_id         text NOT NULL REFERENCES gifts,
  quantity        integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  coins           integer NOT NULL CHECK (coins > 0),
  idempotency_key uuid NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sender_id, idempotency_key)
);
CREATE INDEX gift_sends_room_idx ON gift_sends (room_id, sender_id);

ALTER TABLE rooms ADD COLUMN diamonds bigint NOT NULL DEFAULT 0;
