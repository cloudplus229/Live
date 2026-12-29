import { requireAdmin, setAccess } from "@/lib/admin";
import { readJson, respond } from "@/lib/api";
import { InputError } from "@/lib/validate";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const admin = await requireAdmin();
    const { canHost, banned } = await readJson(request);
    if (typeof canHost === "boolean") await setAccess(admin, (await params).id, { canHost });
    else if (typeof banned === "boolean") await setAccess(admin, (await params).id, { banned });
    else throw new InputError("ข้อมูลไม่ถูกต้อง");
  });
