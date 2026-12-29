import { getMember, requireAdmin } from "@/lib/admin";
import { HttpError, readJson, respond } from "@/lib/api";
import { parseCoins } from "@/lib/validate";
import { adjustCoins, getWallet } from "@/lib/wallet";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const admin = await requireAdmin();
    const member = await getMember((await params).id);
    if (!member) throw new HttpError(404, "ไม่พบสมาชิกคนนี้");
    await adjustCoins({ adminId: admin.id, userId: member.id, ...parseCoins(await readJson(request)) });
    return { wallet: await getWallet(member.id) };
  });
