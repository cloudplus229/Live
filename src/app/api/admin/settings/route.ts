import { requireAdmin, setNewUsersCanHost, setVerifyEmail } from "@/lib/admin";
import { readJson, respond } from "@/lib/api";
import { InputError } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    const admin = await requireAdmin();
    const { newUsersCanHost, verifyEmail } = await readJson(request);
    if (typeof verifyEmail === "boolean") return setVerifyEmail(admin, verifyEmail);
    if (typeof newUsersCanHost !== "boolean") throw new InputError("ข้อมูลไม่ถูกต้อง");
    await setNewUsersCanHost(admin, newUsersCanHost);
  });
