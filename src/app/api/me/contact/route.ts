import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { getContact, mustVerifyEmail, proveEmail, saveEmail, savePhone } from "@/lib/contact";
import { currentUser } from "@/lib/session";
import { parseContact } from "@/lib/validate";

/** ช่องที่ไม่ได้ส่งมาคงค่าเดิม ตอบ verify เมื่อส่งรหัสไปแล้วและยังไม่ได้บันทึกอีเมล */
export const POST = (request: Request) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    await limit(`profile:${user.id}`, 10, 60_000);
    const input = await readJson(request);
    const { email, phone } = parseContact(input);
    if (phone) await savePhone(user.id, phone);
    if (email) {
      const old = await getContact(user.id);
      if (email !== old.email || !old.emailVerified) {
        const verifying = await mustVerifyEmail();
        const verify = verifying ? await proveEmail(email, input, clientIp(request), user.id) : null;
        if (verify) return { verify };
        await saveEmail(user.id, email, verifying);
      }
    }
    return getContact(user.id);
  });
