import { query } from "./db";

/** เหรียญที่ต้องส่งสะสมเพื่อถึง Level 2 ระดับถัดไปห่างขึ้นเรื่อย ๆ: 100, 400, 900, 1,600 ... */
const COINS_FOR_LEVEL_2 = 100;

/** ระดับคิดจากเหรียญที่ใช้ส่งของขวัญทั้งหมด แก้เกณฑ์ที่นี่ที่เดียว ไม่ได้เก็บระดับไว้ในฐานข้อมูล */
export const levelFor = (coinsSent: number) => Math.floor(Math.sqrt(coinsSent / COINS_FOR_LEVEL_2)) + 1;

/** เหรียญสะสมขั้นต่ำของระดับนี้ */
export const coinsFor = (level: number) => (level - 1) ** 2 * COINS_FOR_LEVEL_2;

export async function coinsSent(userId: string): Promise<number> {
  const [{ coins }] = await query<{ coins: number }>("SELECT coalesce(sum(coins), 0)::float8 AS coins FROM gift_sends WHERE sender_id = $1", [userId]);
  return coins;
}

export const getLevel = async (userId: string) => levelFor(await coinsSent(userId));

const AHEAD = 5;

/** ข้อมูลของหน้า Level steps คือเหรียญสะสมขั้นต่ำของระดับนี้และอีก 5 ระดับถัดไป */
export async function levelProgress(userId: string): Promise<{ level: number; coinsSent: number; levelSteps: number[] }> {
  const coins = await coinsSent(userId);
  const level = levelFor(coins);
  return { level, coinsSent: coins, levelSteps: Array.from({ length: AHEAD + 1 }, (_, i) => coinsFor(level + i)) };
}
