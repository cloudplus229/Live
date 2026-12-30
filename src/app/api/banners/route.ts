import { respond } from "@/lib/api";
import { bannerUrl, listBanners } from "@/lib/banners";

export const GET = () => respond(async () => ({ banners: (await listBanners()).map((b) => ({ ...b, image: bannerUrl(b.id) })) }));
