import { originPath, relayPath } from "./media";
import type { MediaNode } from "./nodes";

const MAX_SDP = 64 * 1024;

/** คืน null เมื่อใหญ่เกินไป */
export async function readSdp(request: Request): Promise<string | null> {
  const sdp = await request.text();
  return sdp.length > MAX_SDP ? null : sdp;
}

type Call = { node: MediaNode; origin: MediaNode; roomId: string; kind: "whip" | "whep"; authorization: string | null; sdp?: string; session?: string };

/**
 * ส่งต่อคำขอเริ่ม (มี sdp) และจบ (มี session) การเชื่อมต่อวิดีโอแบบ WHIP และ WHEP ไปยังเครื่องวิดีโอในเครือข่ายภายใน
 * ผ่านที่นี่แค่คำขอสั้น ๆ ส่วนภาพและเสียงวิ่งตรงระหว่างผู้ใช้กับเครื่องวิดีโอ
 */
export async function proxyMedia({ node, origin, roomId, kind, authorization, sdp, session }: Call): Promise<Response> {
  const path = node.name === origin.name ? originPath(roomId) : relayPath(origin, roomId);
  const headers = new Headers();
  if (authorization) headers.set("Authorization", authorization);
  if (sdp !== undefined) headers.set("Content-Type", "application/sdp");
  let response: Response;
  try {
    response = await fetch(`http://${node.address}:8889/${path}/${kind}${session ? `/${session}` : ""}`, {
      method: sdp === undefined ? "DELETE" : "POST",
      headers,
      body: sdp,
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
  if (created) answer.set("Location", `/media/${node.name}/${roomId}/${kind}/${created}`);
  return new Response(await response.text(), { status: response.status, headers: answer });
}
