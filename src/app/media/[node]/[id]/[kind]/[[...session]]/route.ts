import { originPath, relayPath } from "@/lib/media";
import { getNode } from "@/lib/nodes";
import { getRoom } from "@/lib/rooms";
import { isUuid } from "@/lib/validate";

const MAX_SDP = 64 * 1024;
type Context = { params: Promise<{ node: string; id: string; kind: string; session?: string[] }> };

/**
 * ส่งต่อคำขอเริ่มและจบการเชื่อมต่อวิดีโอ (WHIP และ WHEP) ไปยังเครื่องวิดีโอในเครือข่ายภายใน
 * ผ่านที่นี่แค่คำขอสั้น ๆ ส่วนภาพและเสียงวิ่งตรงระหว่างเบราว์เซอร์กับเครื่องวิดีโอ
 */
async function forward(request: Request, context: Context): Promise<Response> {
  const { node: name, id, kind, session = [] } = await context.params;
  const starting = request.method === "POST";
  if (!isUuid(id) || !["whip", "whep"].includes(kind) || session.length !== (starting ? 0 : 1) || !session.every((s) => /^[\w-]+$/.test(s))) {
    return new Response(null, { status: 404 });
  }
  const room = await getRoom(id);
  const [node, origin] = await Promise.all([getNode(name), getNode(room?.origin ?? null)]);
  if (!node || !origin || (kind === "whip" && node.name !== origin.name)) return new Response(null, { status: 404 });

  const body = starting ? await request.text() : undefined;
  if (body && body.length > MAX_SDP) return new Response(null, { status: 413 });
  const path = node.name === origin.name ? originPath(id) : relayPath(origin, id);
  const headers = new Headers();
  for (const header of ["Authorization", "Content-Type"]) {
    const value = request.headers.get(header);
    if (value) headers.set(header, value);
  }
  let response: Response;
  try {
    response = await fetch(`http://${node.address}:8889/${[path, kind, ...session].join("/")}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    console.error(`ส่งต่อไปเครื่องวิดีโอ ${node.name} ไม่ได้:`, e instanceof Error ? e.message : e);
    return new Response(null, { status: 502 });
  }
  const answer = new Headers({ "Cache-Control": "no-store" });
  const type = response.headers.get("Content-Type");
  if (type) answer.set("Content-Type", type);
  const created = response.headers.get("Location")?.split("/").at(-1);
  if (created) answer.set("Location", `/media/${node.name}/${id}/${kind}/${created}`);
  return new Response(await response.text(), { status: response.status, headers: answer });
}

export { forward as POST, forward as DELETE };
