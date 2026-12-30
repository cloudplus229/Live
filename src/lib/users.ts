import { HttpError } from "./api";
import { query, violatedConstraint } from "./db";
import { createSession } from "./session";
import { claimTrial } from "./wallet";

type NewUser = { username: string; displayName: string; birthDate: string } & ({ passwordHash: string; googleSub?: undefined } | { googleSub: string; passwordHash?: undefined });

/** สร้างบัญชี แจกเหรียญทดลอง แล้วเข้าสู่ระบบ */
export async function signUp(input: NewUser): Promise<void> {
  try {
    const [user] = await query<{ id: string }>(
      "INSERT INTO users (username, display_name, password_hash, google_sub, birth_date, can_host) SELECT $1, $2, $3, $4, $5, new_users_can_host FROM app_settings RETURNING id",
      [input.username, input.displayName, input.passwordHash ?? null, input.googleSub ?? null, input.birthDate],
    );
    await claimTrial(user.id);
    await createSession(user.id);
  } catch (e) {
    const constraint = violatedConstraint(e);
    if (constraint === "users_google_sub_key") throw new HttpError(409, "บัญชี Google นี้สมัครไว้แล้ว กลับไปเข้าสู่ระบบด้วย Google อีกครั้ง");
    if (constraint === "users_username_key") throw new HttpError(409, "ชื่อผู้ใช้นี้มีคนใช้แล้ว");
    throw e;
  }
}
