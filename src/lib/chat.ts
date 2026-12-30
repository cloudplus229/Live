import { avatarOf } from "./avatar";
import { query } from "./db";

const HISTORY = 50;

/** gift มีเฉพาะข้อความที่ระบบสร้างเมื่อมีคนส่งของขวัญ */
export type ChatMessage = { id: number; name: string; avatar: string | null; text: string; host: boolean; gift?: { name: string; image: string; quantity: number } | null };

/** ข้อความล่าสุดของห้อง เรียงจากเก่าไปใหม่ */
export async function recentMessages(roomId: string): Promise<ChatMessage[]> {
  const rows = await query<ChatMessage>(
    `SELECT m.id::float8 AS id, u.display_name AS name, ${avatarOf("u.id")} AS avatar, m.body AS text, m.user_id = r.host_id AS host,
       CASE WHEN s.id IS NOT NULL THEN json_build_object('name', g.name, 'image', g.image, 'quantity', s.quantity) END AS gift
     FROM chat_messages m JOIN users u ON u.id = m.user_id JOIN rooms r ON r.id = m.room_id
       LEFT JOIN gift_sends s ON s.id = m.gift_send_id LEFT JOIN gifts g ON g.id = s.gift_id
     WHERE m.room_id = $1 ORDER BY m.id DESC LIMIT ${HISTORY}`,
    [roomId],
  );
  return rows.reverse();
}

export async function saveMessage(roomId: string, userId: string, text: string): Promise<number> {
  const [{ id }] = await query<{ id: number }>("INSERT INTO chat_messages (room_id, user_id, body) VALUES ($1, $2, $3) RETURNING id::float8 AS id", [roomId, userId, text]);
  return id;
}
