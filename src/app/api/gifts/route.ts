import { respond } from "@/lib/api";
import { currentUser } from "@/lib/session";
import { getWallet, listGifts } from "@/lib/wallet";

export const GET = () =>
  respond(async () => {
    const user = await currentUser();
    return { gifts: await listGifts(), wallet: user && (await getWallet(user.id)) };
  });
