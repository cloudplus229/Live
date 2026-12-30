import { cookies } from "next/headers";
import { env } from "./env";
import { openSignup, sealSignup, SIGNUP_SECONDS, type Flow, type Signup } from "./google";

const FLOW = "live_google_flow";
const SIGNUP = "live_google_signup";

const options = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

export async function saveFlow(flow: Flow): Promise<void> {
  (await cookies()).set(FLOW, JSON.stringify(flow), options(10 * 60));
}

/** อ่านแล้วลบ ใช้ได้ครั้งเดียว */
export async function takeFlow(): Promise<Flow | null> {
  const jar = await cookies();
  const value = jar.get(FLOW)?.value;
  if (!value) return null;
  jar.delete(FLOW);
  try {
    return JSON.parse(value) as Flow;
  } catch {
    return null;
  }
}

export async function saveSignup(signup: Signup): Promise<void> {
  (await cookies()).set(SIGNUP, sealSignup(signup, env.mediaSecret), options(SIGNUP_SECONDS));
}

export async function pendingSignup(): Promise<Signup | null> {
  const value = (await cookies()).get(SIGNUP)?.value;
  return value ? openSignup(value, env.mediaSecret) : null;
}

export async function clearSignup(): Promise<void> {
  (await cookies()).delete(SIGNUP);
}
