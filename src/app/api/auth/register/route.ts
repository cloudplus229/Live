import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { mustVerifyEmail, proveEmail } from "@/lib/contact";
import { hashPassword } from "@/lib/password";
import { ensureUsernameFree, signUp } from "@/lib/users";
import { parseRegistration } from "@/lib/validate";

/** เมื่อเปิดการยืนยันอีเมล คำขอแรกได้ verify กลับไป บัญชีสร้างเมื่อส่งข้อมูลเดิมมาพร้อมรหัสที่ถูกต้อง */
export const POST = (request: Request) =>
  respond(async () => {
    const input = await readJson(request);
    const verifying = await mustVerifyEmail();
    // เน็ตมือถือหลายคนใช้ IP เดียวกัน จึงเผื่อไว้มากกว่าคนเดียว คำขอที่มีรหัสถูกจำกัดด้วยจำนวนครั้งของรหัสอยู่แล้ว
    if (!verifying || input.code === undefined) await limit(`register:${clientIp(request)}`, 30, 60 * 60_000);
    const { password, ...profile } = parseRegistration(input);
    if (verifying) {
      // แอปรุ่นที่ยังไม่มีช่องอีเมล
      if (!profile.email) throw new HttpError(400, "ตอนนี้ต้องยืนยันอีเมลก่อนสมัคร สมัครบนเว็บหรืออัปเดตแอป แล้วกลับมาเข้าสู่ระบบ");
      await ensureUsernameFree(profile.username);
      const verify = await proveEmail(profile.email, input, clientIp(request));
      if (verify) return { verify };
    }
    await signUp({ ...profile, emailVerified: verifying, passwordHash: await hashPassword(password) });
  });
