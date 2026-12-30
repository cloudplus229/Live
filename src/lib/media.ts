import { env } from "./env";
import type { MediaNode } from "./nodes";

/** ชื่อสตรีมใน MediaMTX ต้องตรงกับ paths ใน mediamtx.yml */
export const originPath = (roomId: string) => `live/${roomId}`;
/** เครื่องที่ไม่ได้รับภาพจากผู้ไลฟ์โดยตรง จะดึงต่อจากเครื่องต้นทางตามที่อยู่ในชื่อสตรีม */
export const relayPath = (origin: MediaNode, roomId: string) => `relay/${origin.address}/${roomId}`;
export const roomIdFromPath = (path: string) => /^(?:live|relay\/[0-9.]+)\/([0-9a-f-]{36})$/.exec(path)?.[1] ?? null;

type MediaPath = { name: string; ready: boolean; source: { type: string; id: string } | null; readers: { type: string; id: string }[] };

async function call(node: MediaNode, path: string, method = "GET"): Promise<Response> {
  const response = await fetch(`http://${node.address}:9997${path}`, {
    method,
    headers: { Authorization: "Basic " + Buffer.from(`app:${env.mediaSecret}`).toString("base64") },
    cache: "no-store",
    signal: AbortSignal.timeout(2000),
  });
  if (!response.ok) throw new Error(`MediaMTX ตอบ ${response.status} ที่ ${path}`);
  return response;
}

export async function listStreams(node: MediaNode): Promise<MediaPath[]> {
  const items: MediaPath[] = [];
  for (let page = 0; ; page++) {
    const data = (await (await call(node, `/v3/paths/list?itemsPerPage=500&page=${page}`)).json()) as { pageCount: number; items: MediaPath[] };
    items.push(...data.items);
    if (page + 1 >= data.pageCount) return items;
  }
}

/** ตัดสัญญาณผู้ไลฟ์ ผู้ชมทุกคนในห้องจะหลุดตามไปด้วย */
export async function cutStream(node: MediaNode, stream: MediaPath): Promise<void> {
  if (stream.source?.type === "webRTCSession") await call(node, `/v3/webrtc/sessions/kick/${stream.source.id}`, "POST");
}
