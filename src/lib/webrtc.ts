/** ตัวเชื่อม WHIP (ส่ง) และ WHEP (ดู) ในเบราว์เซอร์ */
import { request, wait } from "./client";

export type Connection = { peer: RTCPeerConnection; close: () => void };
export class ConnectError extends Error {}

const ICE_GATHER_MS = 1000;
const MAX_VIDEO_BITRATE = 1_500_000;

async function negotiate(peer: RTCPeerConnection, url: string, token: string, signal: AbortSignal): Promise<Connection> {
  try {
    await peer.setLocalDescription(await peer.createOffer());
    // เซิร์ฟเวอร์มี IP สาธารณะ จึงส่ง offer ครั้งเดียวได้โดยไม่ต้องรอรายชื่อที่อยู่ครบ
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ICE_GATHER_MS);
      peer.addEventListener("icegatheringstatechange", () => {
        if (peer.iceGatheringState === "complete") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/sdp", Authorization: `Bearer ${token}` },
      body: peer.localDescription!.sdp,
      signal,
    });
    if (!response.ok) throw new ConnectError(`เซิร์ฟเวอร์วิดีโอตอบ ${response.status}`);
    const location = response.headers.get("Location");
    const resource = location && new URL(location, new URL(url, window.location.href)).href;
    const close = () => {
      peer.close();
      // บอกเซิร์ฟเวอร์ว่าออกแล้ว จำนวนผู้ชมจะลดทันที
      if (resource) void fetch(resource, { method: "DELETE", keepalive: true }).catch(() => {});
    };
    try {
      await peer.setRemoteDescription({ type: "answer", sdp: await response.text() });
      signal.throwIfAborted();
    } catch (e) {
      close();
      throw e;
    }
    return { peer, close };
  } catch (e) {
    peer.close();
    throw e;
  }
}

/**
 * ปกติเบราว์เซอร์เริ่มส่งภาพเล็กมาก (เช่น 180x320) แล้วค่อย ๆ ขยาย ผู้ชมจึงเห็นภาพแตกเมื่อเต็มจอ
 * สั่งให้คงขนาดภาพไว้ ถ้าเน็ตหรือเครื่องผู้ไลฟ์ไม่พอจะลดความละเอียดของลายภาพและจำนวนเฟรมแทน
 */
async function keepResolution(sender: RTCRtpSender): Promise<void> {
  const parameters: RTCRtpSendParameters & { degradationPreference?: string } = sender.getParameters();
  parameters.degradationPreference = "maintain-resolution";
  // เบราว์เซอร์ที่ไม่รองรับค่านี้ยังไลฟ์ได้ตามปกติ
  await sender.setParameters(parameters).catch(() => {});
}

export async function publish(url: string, token: string, stream: MediaStream, signal: AbortSignal): Promise<Connection> {
  const peer = new RTCPeerConnection();
  for (const track of stream.getTracks()) {
    if (track.kind === "video") track.contentHint = "motion";
    const { sender } = peer.addTransceiver(track, {
      direction: "sendonly",
      streams: [stream],
      sendEncodings: track.kind === "video" ? [{ maxBitrate: MAX_VIDEO_BITRATE, maxFramerate: 30 }] : undefined,
    });
    if (track.kind === "video") await keepResolution(sender);
  }
  return negotiate(peer, url, token, signal);
}

export async function watch(url: string, token: string, signal: AbortSignal): Promise<Connection & { stream: MediaStream }> {
  const peer = new RTCPeerConnection();
  const stream = new MediaStream();
  peer.addTransceiver("video", { direction: "recvonly" });
  peer.addTransceiver("audio", { direction: "recvonly" });
  peer.addEventListener("track", (e) => stream.addTrack(e.track));
  return { ...(await negotiate(peer, url, token, signal)), stream };
}

/** ดูห้องและต่อใหม่ไปเรื่อย ๆ จนกว่า signal จะยกเลิก */
export async function keepWatching(roomId: string, signal: AbortSignal, on: { stream: (stream: MediaStream) => void; lost?: () => void; retry?: () => void }, preview = false): Promise<void> {
  while (!signal.aborted) {
    try {
      const access = await request<{ url: string; token: string }>(`/api/rooms/${roomId}/join${preview ? "?preview=1" : ""}`, {});
      const link = await watch(access.url, access.token, signal);
      const lost = new Promise<void>((resolve) => {
        onLost(link.peer, resolve);
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      on.stream(link.stream);
      await lost;
      on.lost?.();
      link.close();
    } catch {
      // ผู้ไลฟ์อาจยังไม่ส่งภาพ หรือเน็ตหลุด
    }
    if (signal.aborted) return;
    on.retry?.();
    await wait(1500);
  }
}

/** เรียก callback ครั้งเดียวเมื่อการเชื่อมต่อใช้ไม่ได้แล้ว */
export function onLost(peer: RTCPeerConnection, callback: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const lost = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    callback();
  };
  const check = () => {
    clearTimeout(timer);
    if (peer.connectionState === "failed") lost();
    // disconnected มักกลับมาเองเมื่อสลับเสาหรือ Wi-Fi จึงรอก่อน
    if (peer.connectionState === "disconnected") timer = setTimeout(lost, 4000);
  };
  peer.addEventListener("connectionstatechange", check);
  check();
}
