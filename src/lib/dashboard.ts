import { avatarOf } from "./avatar";
import { query } from "./db";

export const RANGES = [7, 30, 90];

/** วันตามเวลาไทย day เป็น YYYY-MM-DD */
export type Day = { day: string; members: number; rooms: number; coins: number };
type Totals = { members: number; rooms: number; coins: number; senders: number; topups: number };
export type TopGift = { id: string; name: string; image: string; quantity: number; coins: number };
export type TopHost = { id: string; username: string; name: string; avatar: string | null; coins: number };
export type Dashboard = {
  now: { rooms: number; viewers: number; members: number; coins: number };
  current: Totals;
  /** ช่วงก่อนหน้าที่ยาวเท่ากัน และนับถึงเวลาเดียวกันของวัน */
  previous: Totals;
  days: Day[];
  gifts: TopGift[];
  hosts: TopHost[];
};

const TODAY = "(now() AT TIME ZONE 'Asia/Bangkok')::date";
/** เวลาเริ่มของช่วง $1 วันที่นับวันนี้เป็นวันสุดท้าย */
const START = `((${TODAY} - ($1::int - 1))::timestamp AT TIME ZONE 'Asia/Bangkok')`;
const dayOf = (column: string) => `(${column} AT TIME ZONE 'Asia/Bangkok')::date`;

const totals = async (days: number, back: number): Promise<Totals> => {
  const within = (column: string) => `${column} >= ${START} - make_interval(days => $2) AND ${column} <= now() - make_interval(days => $2)`;
  const [row] = await query<Totals>(
    `SELECT (SELECT count(*) FROM users WHERE ${within("created_at")})::float8 AS members,
       (SELECT count(*) FROM rooms WHERE ${within("started_at")})::float8 AS rooms,
       g.coins, g.senders,
       (SELECT coalesce(sum(amount), 0) FROM ledger_entries WHERE kind = 'topup' AND user_id IS NOT NULL AND ${within("created_at")})::float8 AS topups
     FROM (SELECT coalesce(sum(coins), 0)::float8 AS coins, count(DISTINCT sender_id)::float8 AS senders FROM gift_sends WHERE ${within("created_at")}) g`,
    [days, back],
  );
  return row;
};

export async function getDashboard(days: number): Promise<Dashboard> {
  const [[now], current, previous, daily, gifts, hosts] = await Promise.all([
    query<Dashboard["now"]>(
      `SELECT count(*)::float8 AS rooms, coalesce(sum(viewers), 0)::float8 AS viewers,
         (SELECT count(*) FROM users)::float8 AS members, (SELECT coalesce(sum(coins), 0) FROM wallets)::float8 AS coins
       FROM rooms WHERE status = 'live' AND online`,
    ),
    totals(days, 0),
    totals(days, days),
    query<Day>(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, coalesce(u.n, 0)::float8 AS members, coalesce(r.n, 0)::float8 AS rooms, coalesce(g.n, 0)::float8 AS coins
       FROM (SELECT ${TODAY} - i AS day FROM generate_series(0, $1::int - 1) i) d
       LEFT JOIN (SELECT ${dayOf("created_at")} AS day, count(*) AS n FROM users WHERE created_at >= ${START} GROUP BY 1) u USING (day)
       LEFT JOIN (SELECT ${dayOf("started_at")} AS day, count(*) AS n FROM rooms WHERE started_at >= ${START} GROUP BY 1) r USING (day)
       LEFT JOIN (SELECT ${dayOf("created_at")} AS day, sum(coins) AS n FROM gift_sends WHERE created_at >= ${START} GROUP BY 1) g USING (day)
       ORDER BY d.day`,
      [days],
    ),
    query<TopGift>(
      `SELECT g.id, g.name, g.image, s.quantity, s.coins FROM (
         SELECT gift_id, sum(quantity)::float8 AS quantity, sum(coins)::float8 AS coins FROM gift_sends WHERE created_at >= ${START} GROUP BY 1
       ) s JOIN gifts g ON g.id = s.gift_id ORDER BY s.coins DESC, g.id LIMIT 5`,
      [days],
    ),
    query<TopHost>(
      `SELECT u.id, u.username, u.display_name AS name, ${avatarOf("u.id")} AS avatar, s.coins FROM (
         SELECT receiver_id, sum(coins)::float8 AS coins FROM gift_sends WHERE created_at >= ${START} GROUP BY 1
       ) s JOIN users u ON u.id = s.receiver_id ORDER BY s.coins DESC, u.id LIMIT 5`,
      [days],
    ),
  ]);
  return { now, current, previous, days: daily, gifts, hosts };
}
