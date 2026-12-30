import { clientIp, HttpError, limit, readJson, respond } from "@/lib/api";
import { clearSignup, pendingSignup } from "@/lib/google-cookies";
import { signUp } from "@/lib/users";
import { parseProfile } from "@/lib/validate";

/** ขั้นสุดท้ายของการสมัครด้วย Google ตัวตนมาจากคุกกี้ที่เซ็นไว้ ไม่ได้มาจากฟอร์ม */
export const POST = (request: Request) =>
  respond(async () => {
    await limit(`register:${clientIp(request)}`, 30, 60 * 60_000);
    const signup = await pendingSignup();
    if (!signup) throw new HttpError(401, "ใช้เวลานานเกินไป กลับไปกดดำเนินการต่อด้วย Google อีกครั้ง");
    await signUp({ ...parseProfile(await readJson(request)), googleSub: signup.sub });
    await clearSignup();
  });
