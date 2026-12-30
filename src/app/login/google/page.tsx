import { redirect } from "next/navigation";
import { GoogleSignup } from "@/components/google-signup";
import { pendingSignup } from "@/lib/google-cookies";
import { currentUser } from "@/lib/session";
import { safeNext } from "@/lib/validate";

export default async function FinishGoogleSignup() {
  const signup = await pendingSignup();
  const next = safeNext(signup?.next);
  if (await currentUser()) redirect(next);
  if (!signup) redirect("/login?error=expired");
  // ช่องชื่อที่แสดงรับไม่เกิน 30 ตัว ตัดทั้งตัวอักษรเพื่อไม่ให้อีโมจิขาดครึ่ง
  let name = "";
  for (const letter of signup.name.trim()) {
    if (name.length + letter.length > 30) break;
    name += letter;
  }
  return <GoogleSignup name={name} email={signup.email} next={next} />;
}
