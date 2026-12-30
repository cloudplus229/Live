import { randomUUID } from "node:crypto";
import type pg from "pg";
import { logAction } from "./admin";
import { HttpError } from "./api";
import { avatarOf } from "./avatar";
import { query, transaction } from "./db";
import { TRIAL_COINS } from "./validate";

/** เพชรที่ผู้ไลฟ์ได้ต่อหนึ่งเหรียญ ต้องกำหนดส่วนแบ่งจริงก่อนเปิดขายเหรียญ */
const DIAMONDS_PER_COIN = 1;

export type GiftLook = { image: string; animation: string | null; effect: "float" | "spotlight" | "drive" | "launch" };
export type Gift = GiftLook & { id: string; name: string; price: number };
export type Wallet = { coins: number; diamonds: number; trialReady: boolean };
/** roomDiamonds คือยอดรวมของห้องหลังรับของขวัญชิ้นนี้ chatId คือข้อความในแชตที่บอกว่าส่งของขวัญ */
export type GiftEvent = GiftLook & { id: string; sender: string; avatar: string | null; giftId: string; name: string; /** ราคาต่อชิ้น ยิ่งแพงเอฟเฟกต์ยิ่งใหญ่ */ price: number; quantity: number; roomDiamonds: number; chatId: number };

type Entry = { userId: string | null; currency: "coin" | "diamond"; amount: number };

/** เขียนบัญชีและปรับยอดคงเหลือไปพร้อมกัน ผู้เรียกต้องล็อกกระเป๋าไว้ก่อน */
async function post(client: pg.PoolClient, id: string, kind: "trial" | "gift" | "topup" | "deduct", entries: Entry[]): Promise<void> {
  for (const currency of ["coin", "diamond"]) {
    if (entries.filter((e) => e.currency === currency).reduce((sum, e) => sum + e.amount, 0) !== 0) throw new Error("บัญชีไม่สมดุล");
  }
  for (const { userId, currency, amount } of entries) {
    await client.query("INSERT INTO ledger_entries (transaction_id, kind, user_id, currency, amount) VALUES ($1, $2, $3, $4, $5)", [id, kind, userId, currency, amount]);
    if (userId) await client.query(`UPDATE wallets SET ${currency === "coin" ? "coins = coins" : "diamonds = diamonds"} + $2 WHERE user_id = $1`, [userId, amount]);
  }
}

/** ล็อกตามลำดับ id เสมอ เพื่อไม่ให้สองคนที่ส่งของขวัญหากันรอกันเอง */
async function lockWallets(client: pg.PoolClient, userIds: string[]) {
  const ids = [...new Set(userIds)].sort();
  await client.query("INSERT INTO wallets (user_id) SELECT unnest($1::uuid[]) ORDER BY 1 ON CONFLICT DO NOTHING", [ids]);
  const { rows } = await client.query<{ user_id: string; coins: number; trial_ready: boolean }>(
    `SELECT user_id, coins::float8 AS coins, (last_trial_at IS NULL OR last_trial_at < now() - interval '1 day') AS trial_ready
     FROM wallets WHERE user_id = ANY($1) ORDER BY user_id FOR UPDATE`,
    [ids],
  );
  return new Map(rows.map((r) => [r.user_id, r]));
}

export const listGifts = () => query<Gift>("SELECT id, name, price, image, animation, effect FROM gifts WHERE active ORDER BY price");

export async function getWallet(userId: string): Promise<Wallet> {
  const [wallet] = await query<Wallet>(
    `SELECT coins::float8 AS coins, diamonds::float8 AS diamonds, (last_trial_at IS NULL OR last_trial_at < now() - interval '1 day') AS "trialReady" FROM wallets WHERE user_id = $1`,
    [userId],
  );
  return wallet ?? { coins: 0, diamonds: 0, trialReady: true };
}

/** แจกเหรียญทดลอง วันละครั้ง */
export async function claimTrial(userId: string): Promise<void> {
  await transaction(async (client) => {
    const wallet = (await lockWallets(client, [userId])).get(userId)!;
    if (!wallet.trial_ready) throw new HttpError(409, "วันนี้รับเหรียญทดลองไปแล้ว");
    await client.query("UPDATE wallets SET last_trial_at = now() WHERE user_id = $1", [userId]);
    await post(client, randomUUID(), "trial", [
      { userId, currency: "coin", amount: TRIAL_COINS },
      { userId: null, currency: "coin", amount: -TRIAL_COINS },
    ]);
  });
}

/** แอดมินเติมหรือหักเหรียญ ส่งซ้ำด้วย key เดิมไม่มีผลเพิ่ม */
export async function adjustCoins(input: { adminId: string; userId: string; amount: number; note: string; key: string }): Promise<void> {
  const { adminId, userId, amount, note, key } = input;
  await transaction(async (client) => {
    const wallet = (await lockWallets(client, [userId])).get(userId)!;
    const before = (await client.query<{ user_id: string | null; amount: number }>("SELECT user_id, (detail->>'amount')::float8 AS amount FROM admin_actions WHERE id = $1", [key])).rows[0];
    if (before) {
      if (before.user_id !== userId || before.amount !== amount) throw new HttpError(409, "คำสั่งนี้ถูกใช้ไปแล้ว");
      return;
    }
    if (wallet.coins + amount < 0) throw new HttpError(409, "สมาชิกมีเหรียญไม่พอให้หัก");
    await post(client, key, amount > 0 ? "topup" : "deduct", [
      { userId, currency: "coin", amount },
      { userId: null, currency: "coin", amount: -amount },
    ]);
    await logAction(client, { id: key, adminId, userId, action: "coins", detail: { amount, note, balance: wallet.coins + amount } });
  });
}

type SendInput = { roomId: string; senderId: string; senderName: string; senderAvatar: string | null; giftId: string; quantity: number; price?: number; key: string };

/** คืน event เฉพาะครั้งแรก การส่งซ้ำด้วย key เดิมไม่หักเหรียญและไม่ประกาศซ้ำ */
export async function sendGift(input: SendInput): Promise<{ event: GiftEvent | null }> {
  return transaction(async (client) => {
    // ล็อกห้องไว้ ไม่ให้จบระหว่างที่กำลังหักเหรียญ
    const room = (await client.query<{ host_id: string; status: string }>("SELECT host_id, status FROM rooms WHERE id = $1 FOR NO KEY UPDATE", [input.roomId])).rows[0];
    if (!room) throw new HttpError(404, "ไม่พบห้องนี้");
    if (room.host_id === input.senderId) throw new HttpError(403, "ส่งของขวัญให้ตัวเองไม่ได้");

    const wallets = await lockWallets(client, [input.senderId, room.host_id]);
    const before = (
      await client.query<{ room_id: string; gift_id: string; quantity: number }>("SELECT room_id, gift_id, quantity FROM gift_sends WHERE sender_id = $1 AND idempotency_key = $2", [input.senderId, input.key])
    ).rows[0];
    if (before) {
      if (before.room_id !== input.roomId || before.gift_id !== input.giftId || before.quantity !== input.quantity) throw new HttpError(409, "คำสั่งนี้ถูกใช้ไปแล้ว");
      return { event: null };
    }
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้จบไลฟ์แล้ว");

    const gift = (await client.query<Gift>("SELECT id, name, price, image, animation, effect FROM gifts WHERE id = $1 AND active", [input.giftId])).rows[0];
    if (!gift) throw new HttpError(404, "ไม่มีของขวัญนี้แล้ว");
    if (input.price !== undefined && input.price !== gift.price) throw new HttpError(409, "ราคาของขวัญเปลี่ยนแล้ว ตรวจราคาใหม่ก่อนส่ง");
    const coins = gift.price * input.quantity;
    if (wallets.get(input.senderId)!.coins < coins) throw new HttpError(402, "เหรียญไม่พอ");

    const diamonds = coins * DIAMONDS_PER_COIN;
    const id = randomUUID();
    await client.query(
      "INSERT INTO gift_sends (id, room_id, sender_id, receiver_id, gift_id, quantity, coins, idempotency_key) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, input.roomId, input.senderId, room.host_id, gift.id, input.quantity, coins, input.key],
    );
    await post(client, id, "gift", [
      { userId: input.senderId, currency: "coin", amount: -coins },
      { userId: null, currency: "coin", amount: coins },
      { userId: room.host_id, currency: "diamond", amount: diamonds },
      { userId: null, currency: "diamond", amount: -diamonds },
    ]);
    const [total] = (await client.query<{ diamonds: number }>("UPDATE rooms SET diamonds = diamonds + $2 WHERE id = $1 RETURNING diamonds::float8 AS diamonds", [input.roomId, diamonds])).rows;
    const [chat] = (
      await client.query<{ id: number }>("INSERT INTO chat_messages (room_id, user_id, body, gift_send_id) VALUES ($1, $2, $3, $4) RETURNING id::float8 AS id", [
        input.roomId,
        input.senderId,
        `ส่ง${gift.name} ×${input.quantity}`,
        id,
      ])
    ).rows;
    const { image, animation, effect } = gift;
    return { event: { id, sender: input.senderName, avatar: input.senderAvatar, giftId: gift.id, name: gift.name, price: gift.price, image, animation, effect, quantity: input.quantity, roomDiamonds: total.diamonds, chatId: chat.id } };
  });
}

export type Supporter = { name: string; avatar: string | null; coins: number };

export const topSupporters = (roomId: string) =>
  query<Supporter>(
    `SELECT u.display_name AS name, ${avatarOf("u.id")} AS avatar, sum(g.coins)::float8 AS coins FROM gift_sends g JOIN users u ON u.id = g.sender_id
     WHERE g.room_id = $1 GROUP BY u.id ORDER BY coins DESC, min(g.created_at) LIMIT 3`,
    [roomId],
  );

/** diamonds คิดด้วยอัตราเดียวกับตอนรับ */
export type ReceivedGift = { id: string; sender: string; name: string; image: string; quantity: number; diamonds: number; at: string };

/** ของขวัญล่าสุดที่ห้องได้รับ ใหม่สุดก่อน */
export const receivedGifts = (roomId: string) =>
  query<ReceivedGift>(
    `SELECT s.id, u.display_name AS sender, g.name, g.image, s.quantity, s.coins * $2::int AS diamonds, s.created_at AS at
     FROM gift_sends s JOIN users u ON u.id = s.sender_id JOIN gifts g ON g.id = s.gift_id
     WHERE s.room_id = $1 ORDER BY s.created_at DESC, s.id LIMIT 100`,
    [roomId, DIAMONDS_PER_COIN],
  );
