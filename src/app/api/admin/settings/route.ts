import { requireAdmin, setNewUsersCanHost } from "@/lib/admin";
import { readJson, respond } from "@/lib/api";
import { InputError } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    const admin = await requireAdmin();
    const { newUsersCanHost } = await readJson(request);
    if (typeof newUsersCanHost !== "boolean") throw new InputError("ข้อมูลไม่ถูกต้อง");
    await setNewUsersCanHost(admin, newUsersCanHost);
  });
