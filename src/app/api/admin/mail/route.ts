import { removeMail, requireAdmin, saveMail, testMail } from "@/lib/admin";
import { limit, readJson, respond } from "@/lib/api";
import { parseEmail, parseMail } from "@/lib/validate";

/** ไม่มีคำขอไหนตอบรหัสผ่านกลับไป มี test คือลองส่งด้วยค่าที่ใช้อยู่โดยไม่บันทึกอะไร */
export const POST = (request: Request) =>
  respond(async () => {
    const admin = await requireAdmin();
    await limit(`mail-test:${admin.id}`, 20, 60 * 60_000);
    const input = await readJson(request);
    const to = parseEmail(input.to);
    if (input.test === true) await testMail(to);
    else await saveMail(admin, parseMail(input), to);
  });

export const DELETE = () => respond(async () => removeMail(await requireAdmin()));
