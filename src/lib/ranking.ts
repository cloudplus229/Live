import { avatarOf } from "./avatar";
import { query } from "./db";

export const RANKING_DAYS = 7;
const SHOWN = 20;
/** หน้าแรกโหลดใหม่ทุก 5 วินาทีต่อผู้ชมหนึ่งคน จึงไม่รวมยอดใหม่ทุกครั้ง */
const TOP_CACHE_MS = 30_000;

export type Ranked = { id: string; name: string; avatar: string | null; coins: number };
export type Board = "senders" | "hosts";

/** อันดับจากของขวัญที่ส่งจริงใน 7 วันล่าสุด ไม่รวมบัญชีที่ถูกระงับ */
export const getRanking = (board: Board) =>
  query<Ranked>(
    `SELECT u.id, u.display_name AS name, ${avatarOf("u.id")} AS avatar, s.coins FROM (
       SELECT ${board === "senders" ? "sender_id" : "receiver_id"} AS user_id, sum(coins)::float8 AS coins
       FROM gift_sends WHERE created_at >= now() - make_interval(days => $1) GROUP BY 1
     ) s JOIN users u ON u.id = s.user_id WHERE u.banned_at IS NULL ORDER BY s.coins DESC, u.id LIMIT ${SHOWN}`,
    [RANKING_DAYS],
  );

let cached: { at: number; top: Promise<Ranked[]> } | undefined;

export function topSenders(): Promise<Ranked[]> {
  if (!cached || Date.now() - cached.at > TOP_CACHE_MS) {
    const top = getRanking("senders").then((r) => r.slice(0, 3));
    cached = { at: Date.now(), top };
    // ถ้าอ่านไม่ได้ ครั้งหน้าต้องลองใหม่ ไม่ใช่จำข้อผิดพลาดไว้
    top.catch(() => (cached = undefined));
  }
  return cached.top;
}
