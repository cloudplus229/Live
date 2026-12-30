import { HttpError } from "./api";
import { EMAIL_TAKEN, ensureEmailFree } from "./contact";
import { query, violatedConstraint } from "./db";
import { createSession } from "./session";
import { claimTrial } from "./wallet";

type NewUser = { username: string; displayName: string; birthDate: string; email: string | null; emailVerified: boolean; phone: string | null } & ({ passwordHash: string; googleSub?: undefined } | { googleSub: string; passwordHash?: undefined });

const USERNAME_TAKEN = "ชื่อผู้ใช้นี้มีคนใช้แล้ว";

/** บอกก่อนส่งรหัสไปทางอีเมล การกันชื่อซ้ำจริงอยู่ที่ฐานข้อมูล */
export async function ensureUsernameFree(username: string): Promise<void> {
  if ((await query("SELECT 1 FROM users WHERE lower(username) = lower($1)", [username])).length) throw new HttpError(409, USERNAME_TAKEN);
}

/** สร้างบัญชี แจกเหรียญทดลอง แล้วเข้าสู่ระบบ */
export async function signUp(input: NewUser): Promise<void> {
  if (input.email && !input.emailVerified) await ensureEmailFree(input.email);
  try {
    const [user] = await query<{ id: string }>(
      `INSERT INTO users (username, display_name, password_hash, google_sub, birth_date, email, email_verified_at, phone, can_host)
       SELECT $1, $2, $3, $4, $5, $6, CASE WHEN $7 THEN now() END, $8, new_users_can_host FROM app_settings RETURNING id`,
      [input.username, input.displayName, input.passwordHash ?? null, input.googleSub ?? null, input.birthDate, input.email, input.emailVerified, input.phone],
    );
    await claimTrial(user.id);
    await createSession(user.id);
  } catch (e) {
    const constraint = violatedConstraint(e);
    if (constraint === "users_google_sub_key") throw new HttpError(409, "บัญชี Google นี้สมัครไว้แล้ว กลับไปเข้าสู่ระบบด้วย Google อีกครั้ง");
    if (constraint === "users_username_key") throw new HttpError(409, USERNAME_TAKEN);
    if (constraint === "users_verified_email_key") throw new HttpError(409, input.googleSub ? `${EMAIL_TAKEN} ถ้าเป็นบัญชีของคุณ เข้าสู่ระบบด้วยรหัสผ่านแล้วเชื่อม Google ในหน้าตั้งค่า` : EMAIL_TAKEN);
    throw e;
  }
}
