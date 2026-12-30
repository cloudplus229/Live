import { env } from "@/lib/env";
import { authorizeUrl, newFlow } from "@/lib/google";
import { saveFlow } from "@/lib/google-cookies";
import { currentUser } from "@/lib/session";
import { safeNext } from "@/lib/validate";

const go = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

/** พาไปหน้า Google ใส่ link=1 เมื่อสมาชิกที่เข้าสู่ระบบอยู่ต้องการเชื่อมบัญชี */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const next = safeNext(params.get("next"));
  if (!env.google) return go("/login");
  let linkTo: string | undefined;
  if (params.has("link")) {
    const user = await currentUser();
    if (!user) return go("/login?next=/me");
    linkTo = user.id;
  }
  const flow = newFlow(next, linkTo);
  await saveFlow(flow);
  return go(authorizeUrl(flow, env.google.id));
}
