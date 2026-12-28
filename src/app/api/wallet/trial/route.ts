import { HttpError, respond } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { claimTrial, getWallet } from "@/lib/wallet";

export const POST = () =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    await claimTrial(user.id);
    return { wallet: await getWallet(user.id) };
  });
