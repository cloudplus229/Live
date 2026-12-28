import { env } from "./env";

/** ชื่อสตรีมใน MediaMTX ต้องตรงกับ paths ใน mediamtx.yml */
export const mediaPath = (roomId: string) => `live/${roomId}`;
export const roomIdFromPath = (path: string) => /^live\/([0-9a-f-]{36})$/.exec(path)?.[1] ?? null;

type MediaPath = { name: string; ready: boolean; source: { type: string; id: string } | null; readers: unknown[] };

async function call(path: string, method = "GET"): Promise<Response> {
  const response = await fetch(env.mediaApiUrl + path, {
    method,
    headers: { Authorization: "Basic " + Buffer.from(`app:${env.mediaSecret}`).toString("base64") },
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`MediaMTX ตอบ ${response.status} ที่ ${path}`);
  return response;
}

export async function listStreams(): Promise<MediaPath[]> {
  const items: MediaPath[] = [];
  for (let page = 0; ; page++) {
    const data = (await (await call(`/v3/paths/list?itemsPerPage=500&page=${page}`)).json()) as { pageCount: number; items: MediaPath[] };
    items.push(...data.items);
    if (page + 1 >= data.pageCount) return items;
  }
}

/** ตัดสัญญาณผู้ไลฟ์ ผู้ชมทุกคนในห้องจะหลุดตามไปด้วย */
export async function cutStream(stream: MediaPath): Promise<void> {
  if (stream.source?.type === "webRTCSession") await call(`/v3/webrtc/sessions/kick/${stream.source.id}`, "POST");
}
