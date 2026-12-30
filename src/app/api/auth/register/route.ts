import { clientIp, limit, readJson, respond } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { signUp } from "@/lib/users";
import { parseRegistration } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    // เน็ตมือถือหลายคนใช้ IP เดียวกัน จึงเผื่อไว้มากกว่าคนเดียว
    await limit(`register:${clientIp(request)}`, 30, 60 * 60_000);
    const { password, ...profile } = parseRegistration(await readJson(request));
    await signUp({ ...profile, passwordHash: await hashPassword(password) });
  });
