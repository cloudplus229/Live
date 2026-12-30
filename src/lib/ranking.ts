import { avatarOf } from "./avatar";
import { query } from "./db";

export const RANKING_DAYS = 7;
const SHOWN = 20;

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
