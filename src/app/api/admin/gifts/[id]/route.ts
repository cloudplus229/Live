import { requireAdmin, updateGift } from "@/lib/admin";
import { readJson, respond } from "@/lib/api";
import { parseGiftInput } from "@/lib/validate";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const admin = await requireAdmin();
    await updateGift(admin, (await params).id, parseGiftInput(await readJson(request)));
  });
