import { createHash } from "node:crypto";
import { query } from "./db";

const PATH = "/api/avatars/";

/** ส่วนของ SELECT ที่ได้ที่อยู่รูปของสมาชิก หรือ NULL ถ้าไม่มีรูป userId เป็นชื่อคอลัมน์ ห้ามใส่ค่าจากผู้ใช้ */
export const avatarOf = (userId: string) => `(SELECT '${PATH}' || a.hash FROM user_avatars a WHERE a.user_id = ${userId})`;

export async function saveAvatar(userId: string, image: Buffer): Promise<string> {
  const hash = createHash("sha256").update(image).digest("hex");
  await query("INSERT INTO user_avatars (user_id, hash, image) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO UPDATE SET hash = excluded.hash, image = excluded.image", [userId, hash, image]);
  return PATH + hash;
}

export async function removeAvatar(userId: string): Promise<void> {
  await query("DELETE FROM user_avatars WHERE user_id = $1", [userId]);
}

export async function getAvatar(hash: string): Promise<Buffer | null> {
  return (await query<{ image: Buffer }>("SELECT image FROM user_avatars WHERE hash = $1 LIMIT 1", [hash]))[0]?.image ?? null;
}
