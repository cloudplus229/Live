import { requireAdmin } from "@/lib/admin";
import { respond } from "@/lib/api";
import { deleteBanner } from "@/lib/banners";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => deleteBanner(await requireAdmin(), (await params).id));
