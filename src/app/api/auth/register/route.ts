import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { isUniqueViolation, query } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { claimTrial } from "@/lib/wallet";
import { parseRegistration } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    // เน็ตมือถือหลายคนใช้ IP เดียวกัน จึงเผื่อไว้มากกว่าคนเดียว
    await limit(`register:${clientIp(request)}`, 30, 60 * 60_000);
    const input = parseRegistration(await readJson(request));
    try {
      const [user] = await query<{ id: string }>(
        "INSERT INTO users (username, display_name, password_hash, birth_date, can_host) SELECT $1, $2, $3, $4, new_users_can_host FROM app_settings RETURNING id",
        [input.username, input.displayName, await hashPassword(input.password), input.birthDate],
      );
      await claimTrial(user.id);
      await createSession(user.id);
    } catch (e) {
      if (isUniqueViolation(e)) throw new HttpError(409, "ชื่อผู้ใช้นี้มีคนใช้แล้ว");
      throw e;
    }
  });
