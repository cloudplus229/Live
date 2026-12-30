import type pg from "pg";
import { HttpError } from "./api";
import { closeRoom } from "./close-room";
import { getContact } from "./contact";
import { query, transaction } from "./db";
import { env } from "./env";
import { currentMail, MAIL_KEY, savedMail, sendTestMail } from "./mail";
import { liveRoomOf } from "./rooms";
import { decrypt, encrypt } from "./secret";
import { currentUser, type User } from "./session";
import { InputError, isUuid, type GiftInput, type parseMail } from "./validate";

export async function requireAdmin(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
  if (!user.isAdmin) throw new HttpError(403, "หน้านี้สำหรับแอดมินเท่านั้น");
  return user;
}

type ActionName = "coins" | "host_on" | "host_off" | "ban" | "unban" | "gift_create" | "gift_update" | "settings" | "banner_add" | "banner_delete" | "post_delete" | "admin_grant" | "admin_revoke";
type NewAction = { id?: string; adminId: string; action: ActionName; userId?: string; giftId?: string; detail?: Record<string, unknown> };

/** ต้องเรียกในธุรกรรมเดียวกับสิ่งที่ทำ บันทึกกับผลจริงจึงตรงกันเสมอ */
export async function logAction(client: pg.PoolClient, { id, adminId, action, userId, giftId, detail = {} }: NewAction): Promise<void> {
  await client.query("INSERT INTO admin_actions (id, admin_id, action, user_id, gift_id, detail) VALUES (coalesce($1, gen_random_uuid()), $2, $3, $4, $5, $6)", [
    id ?? null, adminId, action, userId ?? null, giftId ?? null, detail,
  ]);
}

export type AdminAction = {
  seq: number;
  action: ActionName;
  admin: string | null;
  userId: string | null;
  user: string | null;
  gift: string | null;
  detail: Record<string, unknown>;
  createdAt: Date;
};

export const ACTIONS_PER_PAGE = 50;

export const listActions = ({ before, coinsOnly = false }: { before?: number; coinsOnly?: boolean } = {}) =>
  query<AdminAction>(
    `SELECT a.seq::float8 AS seq, a.action, m.username AS admin, a.user_id AS "userId", u.username AS "user", g.name AS gift, a.detail, a.created_at AS "createdAt"
     FROM admin_actions a LEFT JOIN users m ON m.id = a.admin_id LEFT JOIN users u ON u.id = a.user_id LEFT JOIN gifts g ON g.id = a.gift_id
     WHERE ($1::bigint IS NULL OR a.seq < $1) ${coinsOnly ? "AND a.action = 'coins'" : ""} ORDER BY a.seq DESC LIMIT ${ACTIONS_PER_PAGE}`,
    [before ?? null],
  );

// สมาชิก

export type Member = {
  id: string;
  username: string;
  displayName: string;
  createdAt: Date;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  isAdmin: boolean;
  canHost: boolean;
  banned: boolean;
  live: boolean;
  coins: number;
  diamonds: number;
};

const MEMBER = `SELECT u.id, u.username, u.display_name AS "displayName", u.created_at AS "createdAt", u.email, u.email_verified_at IS NOT NULL AS "emailVerified", u.phone, u.is_admin AS "isAdmin", u.can_host AS "canHost",
  u.banned_at IS NOT NULL AS banned, EXISTS (SELECT 1 FROM rooms r WHERE r.host_id = u.id AND r.status = 'live') AS live,
  coalesce(w.coins, 0)::float8 AS coins, coalesce(w.diamonds, 0)::float8 AS diamonds
  FROM users u LEFT JOIN wallets w ON w.user_id = u.id`;

export const MEMBER_FILTERS = {
  all: { label: "ทั้งหมด", where: "true" },
  live: { label: "กำลังไลฟ์", where: "EXISTS (SELECT 1 FROM rooms r WHERE r.host_id = u.id AND r.status = 'live')" },
  nohost: { label: "ไม่มีสิทธิ์ไลฟ์", where: "NOT u.can_host" },
  banned: { label: "ถูกระงับ", where: "u.banned_at IS NOT NULL" },
  admin: { label: "แอดมิน", where: "u.is_admin" },
};
export type MemberFilter = keyof typeof MEMBER_FILTERS;
export const MEMBERS_PER_PAGE = 30;

export async function listMembers({ search, filter, page }: { search: string; filter: MemberFilter; page: number }): Promise<{ members: Member[]; total: number }> {
  const where = `WHERE ${MEMBER_FILTERS[filter].where} AND ($1 = '' OR strpos(lower(u.username), lower($1)) > 0 OR strpos(lower(u.display_name), lower($1)) > 0 OR strpos(u.email, lower($1)) > 0 OR strpos(u.phone, $2) > 0)`;
  // เก็บเบอร์แบบ +66 แต่คนค้นด้วย 0 นำหน้า ถ้าไม่ใช่เบอร์ให้ค่าที่ไม่ตรงกับใคร
  const phone = /^[+\d][\d\s-]{3,}$/.test(search) ? search.replace(/[\s-]/g, "").replace(/^0/, "") : "-";
  const [members, [{ total }]] = await Promise.all([
    query<Member>(`${MEMBER} ${where} ORDER BY u.created_at DESC, u.id LIMIT ${MEMBERS_PER_PAGE} OFFSET $3`, [search, phone, (page - 1) * MEMBERS_PER_PAGE]),
    query<{ total: number }>(`SELECT count(*)::int AS total FROM users u ${where}`, [search, phone]),
  ]);
  return { members, total };
}

export async function getMember(id: string): Promise<Member | null> {
  return isUuid(id) ? ((await query<Member>(`${MEMBER} WHERE u.id = $1`, [id]))[0] ?? null) : null;
}

export type LedgerRow = { id: number; kind: "trial" | "gift" | "topup" | "deduct"; currency: "coin" | "diamond"; amount: number; gift: string | null; note: string | null; createdAt: Date };

export const memberLedger = (userId: string) =>
  query<LedgerRow>(
    `SELECT l.id::float8 AS id, l.kind, l.currency, l.amount::float8 AS amount, g.name || ' ×' || s.quantity AS gift, a.detail->>'note' AS note, l.created_at AS "createdAt"
     FROM ledger_entries l LEFT JOIN gift_sends s ON s.id = l.transaction_id LEFT JOIN gifts g ON g.id = s.gift_id LEFT JOIN admin_actions a ON a.id = l.transaction_id
     WHERE l.user_id = $1 ORDER BY l.id DESC LIMIT 50`,
    [userId],
  );

/** เปลี่ยนสิทธิ์ไลฟ์หรือระงับบัญชี ถ้ากำลังไลฟ์อยู่จะถูกตัดทันที */
export async function setAccess(admin: User, userId: string, change: { canHost: boolean } | { banned: boolean }): Promise<void> {
  const allow = "canHost" in change ? change.canHost : !change.banned;
  await transaction(async (client) => {
    const target = isUuid(userId) && (await client.query<{ is_admin: boolean; can_host: boolean; banned: boolean }>("SELECT is_admin, can_host, banned_at IS NOT NULL AS banned FROM users WHERE id = $1 FOR UPDATE", [userId])).rows[0];
    if (!target) throw new HttpError(404, "ไม่พบสมาชิกคนนี้");
    if ("canHost" in change) {
      if (target.can_host === change.canHost) return;
      await client.query("UPDATE users SET can_host = $2 WHERE id = $1", [userId, change.canHost]);
    } else {
      if (change.banned && target.is_admin) throw new HttpError(403, "ระงับแอดมินไม่ได้ ต้องถอดสิทธิ์แอดมินบนเซิร์ฟเวอร์ก่อน");
      if (target.banned === change.banned) return;
      await client.query("UPDATE users SET banned_at = CASE WHEN $2 THEN now() END WHERE id = $1", [userId, change.banned]);
      if (change.banned) await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    }
    await logAction(client, { adminId: admin.id, userId, action: "canHost" in change ? (allow ? "host_on" : "host_off") : allow ? "unban" : "ban" });
  });
  const room = allow ? null : await liveRoomOf(userId);
  if (room) await closeRoom(room);
}

// การตั้งค่า

export async function newUsersCanHost(): Promise<boolean> {
  return (await query<{ on: boolean }>('SELECT new_users_can_host AS "on" FROM app_settings'))[0].on;
}

export async function setNewUsersCanHost(admin: User, on: boolean): Promise<void> {
  await transaction(async (client) => {
    const { rowCount } = await client.query("UPDATE app_settings SET new_users_can_host = $1 WHERE new_users_can_host <> $1", [on]);
    if (rowCount) await logAction(client, { adminId: admin.id, action: "settings", detail: { newUsersCanHost: on } });
  });
}

export async function verifyEmailSetting(): Promise<boolean> {
  return (await query<{ on: boolean }>('SELECT verify_email AS "on" FROM app_settings'))[0].on;
}

/** ต้องส่งอีเมลได้จริงก่อนจึงเปิดได้ ไม่อย่างนั้นจะไม่มีใครสมัครได้ */
export async function setVerifyEmail(admin: User, on: boolean): Promise<void> {
  if (on) {
    const mail = await currentMail();
    if (!mail) throw new HttpError(409, "ตั้งค่าการส่งอีเมลในหน้าอีเมลก่อน");
    const { email } = await getContact(admin.id);
    if (!email) throw new HttpError(409, "ใส่อีเมลของคุณในหน้าตั้งค่าบัญชีก่อน ระบบจะส่งอีเมลทดสอบไปที่นั่น");
    await sendTestMail(mail, email);
  }
  await transaction(async (client) => {
    const { rowCount } = await client.query("UPDATE app_settings SET verify_email = $1 WHERE verify_email <> $1", [on]);
    if (rowCount) await logAction(client, { adminId: admin.id, action: "settings", detail: { verifyEmail: on } });
  });
}

/** ลองส่งด้วยค่าที่ใช้อยู่ */
export async function testMail(to: string): Promise<void> {
  const mail = await currentMail();
  if (!mail) throw new HttpError(409, "ยังไม่ได้ตั้งค่าการส่งอีเมล");
  await sendTestMail(mail, to);
}

/** บันทึกเมื่อส่งอีเมลทดสอบด้วยค่าใหม่ได้แล้วเท่านั้น ค่าที่ผิดจึงไม่ทำให้คนใหม่สมัครไม่ได้ */
export async function saveMail(admin: User, input: ReturnType<typeof parseMail>, to: string): Promise<void> {
  const { host, port, username, fromName, fromAddress } = input;
  let password = input.password;
  if (username && password === null) {
    const saved = await savedMail();
    // ถ้าเปลี่ยนปลายทางแล้วใช้รหัสเดิมได้ ใครก็ส่งรหัสที่ซ่อนไว้ไปที่เครื่องของตัวเองเพื่ออ่านได้
    if (saved?.host === host && saved.port === port && saved.username === username) password = decrypt(saved.password, MAIL_KEY, env.mediaSecret);
    if (!password) throw new InputError("ใส่รหัสผ่าน SMTP");
  }
  if (!username) password = null;
  await sendTestMail({ host, port, user: username || undefined, password: password ?? undefined, from: { name: fromName, address: fromAddress } }, to);
  await transaction(async (client) => {
    await client.query(
      `INSERT INTO mail_settings (host, port, username, password, from_name, from_address) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (only_row) DO UPDATE SET host = $1, port = $2, username = $3, password = $4, from_name = $5, from_address = $6, updated_at = now()`,
      [host, port, username, encrypt(password ?? "", MAIL_KEY, env.mediaSecret), fromName, fromAddress],
    );
    await logAction(client, { adminId: admin.id, action: "settings", detail: { mailHost: host } });
  });
}

export async function removeMail(admin: User): Promise<void> {
  await transaction(async (client) => {
    const { rowCount } = await client.query("DELETE FROM mail_settings");
    if (rowCount) await logAction(client, { adminId: admin.id, action: "settings", detail: { mailHost: null } });
  });
}

// ของขวัญ

export type AdminGift = GiftInput & { id: string; sent: number };

const GIFT_FIELDS = ["name", "price", "active", "effect", "image", "animation"] as const;

export const listAllGifts = () =>
  query<AdminGift>(
    `SELECT g.id, g.name, g.price, g.active, g.effect, g.image, g.animation, coalesce(s.sent, 0)::float8 AS sent
     FROM gifts g LEFT JOIN (SELECT gift_id, sum(quantity) AS sent FROM gift_sends GROUP BY gift_id) s ON s.gift_id = g.id
     ORDER BY g.active DESC, g.price, g.id`,
  );

/** ภาพต้องเป็นไฟล์ที่อัปโหลดแล้ว หรือค่าเดิมของของขวัญชิ้นนี้ */
async function checkImages(client: pg.PoolClient, input: GiftInput, old?: GiftInput): Promise<void> {
  for (const field of ["image", "animation"] as const) {
    const url = input[field];
    if (url === null || url === old?.[field]) continue;
    const hash = /^\/api\/gifts\/images\/([0-9a-f]{64})$/.exec(url)?.[1];
    if (!hash || !(await client.query("SELECT 1 FROM gift_images WHERE hash = $1 FOR UPDATE", [hash])).rowCount) throw new HttpError(400, "ไม่พบภาพนี้ เลือกไฟล์ใหม่อีกครั้ง");
  }
}

export async function createGift(admin: User, id: string, input: GiftInput): Promise<void> {
  await transaction(async (client) => {
    await checkImages(client, input);
    const { rowCount } = await client.query(
      "INSERT INTO gifts (id, name, price, active, effect, image, animation) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING",
      [id, ...GIFT_FIELDS.map((f) => input[f])],
    );
    // ส่งซ้ำด้วยรหัสเดิมหลังเน็ตหลุด ไม่สร้างของขวัญซ้ำ
    if (rowCount) await logAction(client, { adminId: admin.id, giftId: id, action: "gift_create", detail: { name: input.name, price: input.price } });
  });
}

export async function updateGift(admin: User, id: string, input: GiftInput): Promise<void> {
  await transaction(async (client) => {
    const old = (await client.query<GiftInput>("SELECT name, price, active, effect, image, animation FROM gifts WHERE id = $1 FOR UPDATE", [id])).rows[0];
    if (!old) throw new HttpError(404, "ไม่พบของขวัญนี้");
    await checkImages(client, input, old);
    const changes = Object.fromEntries(GIFT_FIELDS.filter((f) => old[f] !== input[f]).map((f) => [f, [old[f], input[f]]]));
    if (Object.keys(changes).length === 0) return;
    await client.query("UPDATE gifts SET name = $2, price = $3, active = $4, effect = $5, image = $6, animation = $7 WHERE id = $1", [id, ...GIFT_FIELDS.map((f) => input[f])]);
    await logAction(client, { adminId: admin.id, giftId: id, action: "gift_update", detail: { changes } });
  });
}

// เหรียญ

export async function coinTotals(): Promise<{ held: number; added: number; deducted: number }> {
  const [totals] = await query<{ held: number; added: number; deducted: number }>(
    `SELECT (SELECT coalesce(sum(coins), 0) FROM wallets)::float8 AS held,
       coalesce(sum(amount) FILTER (WHERE kind = 'topup'), 0)::float8 AS added, coalesce(-sum(amount) FILTER (WHERE kind = 'deduct'), 0)::float8 AS deducted
     FROM ledger_entries WHERE kind IN ('topup', 'deduct') AND user_id IS NOT NULL`,
  );
  return totals;
}
