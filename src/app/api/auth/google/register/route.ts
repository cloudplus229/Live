import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { mustVerifyEmail, proveEmail } from "@/lib/contact";
import { clearSignup, pendingSignup } from "@/lib/google-cookies";
import { ensureUsernameFree, signUp } from "@/lib/users";
import { InputError, parseProfile } from "@/lib/validate";

/** ขั้นสุดท้ายของการสมัครด้วย Google ตัวตนและอีเมลมาจากคุกกี้ที่เซ็นไว้ ไม่ได้มาจากฟอร์ม */
export const POST = (request: Request) =>
  respond(async () => {
    const input = await readJson(request);
    const signup = await pendingSignup();
    if (!signup) throw new HttpError(401, "ใช้เวลานานเกินไป กลับไปกดดำเนินการต่อด้วย Google อีกครั้ง");
    // ถ้า Google ไม่ได้ให้อีเมลที่ยืนยันแล้วมา ใช้ขั้นตอนเดียวกับการสมัครปกติ
    const verifying = !signup.email && (await mustVerifyEmail());
    if (!verifying || input.code === undefined) await limit(`register:${clientIp(request)}`, 30, 60 * 60_000);
    const profile = parseProfile(input);
    const email = signup.email ?? profile.email;
    if (verifying) {
      if (!email) throw new InputError("ใส่อีเมลก่อน");
      await ensureUsernameFree(profile.username);
      const verify = await proveEmail(email, input, clientIp(request));
      if (verify) return { verify };
    }
    await signUp({ ...profile, email, emailVerified: !!signup.email || verifying, googleSub: signup.sub });
    await clearSignup();
  });
