import { proxyMedia, readSdp } from "@/lib/media-proxy";
import { getNode } from "@/lib/nodes";
import { getRoom } from "@/lib/rooms";
import { isUuid } from "@/lib/validate";

type Context = { params: Promise<{ node: string; id: string; kind: string; session?: string[] }> };

/** เริ่มและจบการเชื่อมต่อวิดีโอของเบราว์เซอร์ และจบการเชื่อมต่อของ OBS */
async function forward(request: Request, context: Context): Promise<Response> {
  const { node: name, id, kind, session = [] } = await context.params;
  const starting = request.method === "POST";
  if (!isUuid(id) || (kind !== "whip" && kind !== "whep") || session.length !== (starting ? 0 : 1) || !session.every((s) => /^[\w-]+$/.test(s))) {
    return new Response(null, { status: 404 });
  }
  const room = await getRoom(id);
  const [node, origin] = await Promise.all([getNode(name), getNode(room?.origin ?? null)]);
  if (!node || !origin || (kind === "whip" && node.name !== origin.name)) return new Response(null, { status: 404 });

  const sdp = starting ? await readSdp(request) : undefined;
  if (sdp === null) return new Response(null, { status: 413 });
  return proxyMedia({ node, origin, roomId: id, kind, session: session[0], sdp, authorization: request.headers.get("Authorization") });
}

export { forward as POST, forward as DELETE };
