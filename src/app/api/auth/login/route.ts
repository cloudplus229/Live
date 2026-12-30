import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { checkPassword } from "@/lib/password";
import { createSession } from "@/lib/session";

// ใช้เทียบเมื่อไม่พบผู้ใช้หรือสมัครด้วย Google ซึ่งไม่มีรหัสผ่าน เพื่อให้ใช้เวลาเท่ากันและเดาไม่ได้ว่าชื่อนี้มีอยู่ไหม
const NO_USER = "AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export const POST = (request: Request) =>
  respond(async () => {
    const { username, password } = await readJson(request);
    if (typeof username !== "string" || typeof password !== "string" || password.length > 200) throw new HttpError(400, "ข้อมูลไม่ถูกต้อง");
    const name = username.trim().toLowerCase();
    await limit(`login-ip:${clientIp(request)}`, 50, 15 * 60_000);
    await limit(`login:${clientIp(request)}:${name}`, 10, 15 * 60_000);
    const [user] = await query<{ id: string; password_hash: string | null; banned: boolean }>("SELECT id, password_hash, banned_at IS NOT NULL AS banned FROM users WHERE lower(username) = $1", [name]);
    const ok = await checkPassword(password, user?.password_hash ?? NO_USER);
    if (!user || !ok) throw new HttpError(401, "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
    if (user.banned) throw new HttpError(403, "บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลระบบ");
    await createSession(user.id);
  });
