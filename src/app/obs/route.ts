import { HttpError } from "@/lib/api";
import { env } from "@/lib/env";
import { proxyMedia, readSdp } from "@/lib/media-proxy";
import { assignOrigin, getNode } from "@/lib/nodes";
import { cancelObsStart, hostFromKey, openObsRoom } from "@/lib/obs";
import { createMediaToken } from "@/lib/token";

const refuse = (status: number, reason: string) => new Response(reason, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** ที่อยู่ WHIP ที่ผู้ไลฟ์ใส่ใน OBS ใช้ค่าเดิมได้ทุกครั้ง ระบบหาห้องและเครื่องวิดีโอให้จากสตรีมคีย์ */
export async function POST(request: Request): Promise<Response> {
  const host = await hostFromKey(/^Bearer (\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1] ?? "");
  if (!host) return refuse(401, "สตรีมคีย์ไม่ถูกต้อง หรือบัญชีนี้ไม่มีสิทธิ์ไลฟ์");
  const sdp = await readSdp(request);
  if (!sdp) return refuse(400, "ต้องส่งจากโปรแกรมที่รองรับ WHIP");
  try {
    const { id, started } = await openObsRoom(host);
    const node = await getNode(await assignOrigin(id));
    const answer = node
      ? await proxyMedia({ node, origin: node, roomId: id, kind: "whip", sdp, authorization: `Bearer ${createMediaToken(id, "publish", env.mediaSecret)}` })
      : refuse(503, "ไม่มีเครื่องวิดีโอ");
    if (!answer.ok && started) await cancelObsStart(id);
    return answer;
  } catch (e) {
    if (e instanceof HttpError) return refuse(e.status, e.message);
    console.error(e);
    return refuse(500, "ระบบขัดข้อง ลองใหม่อีกครั้ง");
  }
}
