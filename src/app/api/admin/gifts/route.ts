import { createGift, requireAdmin } from "@/lib/admin";
import { readJson, respond } from "@/lib/api";
import { InputError, isUuid, parseGiftInput } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    const admin = await requireAdmin();
    const body = await readJson(request);
    if (typeof body.id !== "string" || !isUuid(body.id)) throw new InputError("ข้อมูลไม่ถูกต้อง");
    await createGift(admin, body.id, parseGiftInput(body));
  });
