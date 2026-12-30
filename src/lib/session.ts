import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { avatarOf } from "./avatar";
import { query } from "./db";

const COOKIE = "live_session";
const DAYS = 30;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export type User = { id: string; username: string; displayName: string; /** ที่อยู่รูปโปรไฟล์ */ avatar: string | null; birthDate: string; isAdmin: boolean; canHost: boolean };

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  await query("DELETE FROM sessions WHERE expires_at < now()");
  await query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))", [hash(token), userId, DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await query<User>(
    `SELECT u.id, u.username, u.display_name AS "displayName", ${avatarOf("u.id")} AS avatar, to_char(u.birth_date, 'YYYY-MM-DD') AS "birthDate", u.is_admin AS "isAdmin", u.can_host AS "canHost"
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.banned_at IS NULL`,
    [hash(token)],
  );
  return user ?? null;
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hash(token)]);
  jar.delete(COOKIE);
}
