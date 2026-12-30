import { HttpError, limit, readJson, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { parseDisplayName } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    const displayName = parseDisplayName(await readJson(request));
    await limit(`profile:${user.id}`, 10, 60_000);
    await query("UPDATE users SET display_name = $2 WHERE id = $1", [user.id, displayName]);
    return { displayName };
  });
