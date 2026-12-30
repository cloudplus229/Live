/** ตัวเชื่อม WHIP (ส่ง) และ WHEP (ดู) ในเบราว์เซอร์ */
import { request, wait } from "./client";

export type Connection = { peer: RTCPeerConnection; close: () => void };
export class ConnectError extends Error {}

// เซิร์ฟเวอร์เห็นที่อยู่ของผู้ใช้เองเมื่อผู้ใช้ต่อเข้าไป จึงไม่ต้องรอรายชื่อที่อยู่นาน
const ICE_GATHER_MS = 200;
/** ปกติต่อได้ใน 1 วินาที เบราว์เซอร์รอเกิน 15 วินาทีกว่าจะบอกว่าไม่สำเร็จ จึงเลิกรอเองแล้วลองใหม่ */
const CONNECT_MS = 6000;
/** ต่อสำเร็จแล้วแต่ภาพไม่มาภายในเวลานี้ ถือว่าต้องลองทางอื่น */
const FIRST_VIDEO_MS = 5000;
/** ข้อมูลภาพเริ่มมาแล้วแต่ยังไม่ครบเฟรม OBS ที่ตั้งเฟรมหลักห่างอาจใช้ราว 8 วินาที จึงรอนานกว่า */
const FIRST_FRAME_MS = 12_000;
const MAX_VIDEO_BITRATE = 1_500_000;

/** บางเครือข่ายปล่อยเสียงผ่าน UDP แต่ทิ้งภาพ ตัดที่อยู่ UDP ออกแล้วเบราว์เซอร์จะต่อด้วย TCP */
const withoutUdp = (sdp: string) => sdp.split(/\r?\n/).filter((line) => !/^a=candidate:\S+ \d+ udp /i.test(line)).join("\r\n");

async function negotiate(peer: RTCPeerConnection, url: string, token: string, signal: AbortSignal, tcp = false): Promise<Connection> {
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
      body: tcp ? withoutUdp(peer.localDescription!.sdp) : peer.localDescription!.sdp,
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
      const answer = await response.text();
      await peer.setRemoteDescription({ type: "answer", sdp: tcp ? withoutUdp(answer) : answer });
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

/** ใช้ตัวเข้ารหัสอีกแบบก่อน เผื่อตัวที่เบราว์เซอร์เลือกให้ทำงานไม่ได้ในเครื่องนี้ */
function preferOtherCodec(transceiver: RTCRtpTransceiver): void {
  const codecs = RTCRtpSender.getCapabilities?.("video")?.codecs ?? [];
  const isH264 = (c: { mimeType: string }) => c.mimeType.toLowerCase() === "video/h264";
  const other = codecs[0] && isH264(codecs[0]) ? codecs.filter((c) => !isH264(c)) : codecs.filter(isH264);
  if (other.length > 0) transceiver.setCodecPreferences?.([...other, ...codecs.filter((c) => !other.includes(c))]);
}

export type PublishOptions = { tcp?: boolean; otherCodec?: boolean };

export async function publish(url: string, token: string, stream: MediaStream, signal: AbortSignal, { tcp, otherCodec }: PublishOptions = {}): Promise<Connection> {
  const peer = new RTCPeerConnection();
  for (const track of stream.getTracks()) {
    if (track.kind === "video") track.contentHint = "motion";
    const transceiver = peer.addTransceiver(track, {
      direction: "sendonly",
      streams: [stream],
      sendEncodings: track.kind === "video" ? [{ maxBitrate: MAX_VIDEO_BITRATE, maxFramerate: 30 }] : undefined,
    });
    if (track.kind !== "video") continue;
    if (otherCodec) preferOtherCodec(transceiver);
    else await keepResolution(transceiver.sender);
  }
  return negotiate(peer, url, token, signal, tcp);
}

type Stat = { type: string; kind?: string; frames?: number; packetsSent?: number; packetsReceived?: number; framesDecoded?: number };
const statsOf = async (peer: RTCPeerConnection) => [...((await peer.getStats()) as unknown as Map<string, Stat>).values()];

export type VideoProblem = "camera" | "encoder" | "network";

/**
 * ดูว่าภาพของผู้ไลฟ์ไปถึงเซิร์ฟเวอร์จริงหรือไม่ เพราะเสียงอาจไปถึงอย่างเดียว คืน null เมื่อถึงแล้วหรือบอกไม่ได้
 * เซิร์ฟเวอร์ส่งรายงานการรับแยกภาพกับเสียงกลับมาทุกวินาที ถ้ามีแต่รายงานของเสียง แปลว่าภาพหายกลางทาง
 */
export async function findVideoProblem(peer: RTCPeerConnection, signal: AbortSignal): Promise<VideoProblem | null> {
  const deadline = Date.now() + FIRST_VIDEO_MS;
  while (!signal.aborted && peer.connectionState === "connected") {
    const stats = await statsOf(peer);
    const video = (type: string) => stats.find((s) => s.type === type && s.kind === "video");
    if (video("remote-inbound-rtp")) return null;
    if (Date.now() >= deadline) {
      if (!video("outbound-rtp")?.packetsSent) return video("media-source")?.frames ? "encoder" : "camera";
      return stats.some((s) => s.type === "remote-inbound-rtp" && s.kind === "audio") ? "network" : null;
    }
    await wait(500);
  }
  return null;
}

export async function watch(url: string, token: string, signal: AbortSignal, tcp = false): Promise<Connection & { stream: MediaStream }> {
  const peer = new RTCPeerConnection();
  const stream = new MediaStream();
  peer.addTransceiver("video", { direction: "recvonly" });
  peer.addTransceiver("audio", { direction: "recvonly" });
  peer.addEventListener("track", (e) => stream.addTrack(e.track));
  return { ...(await negotiate(peer, url, token, signal, tcp)), stream };
}

/** เมื่อผู้ไลฟ์ส่งมาแต่เสียง MediaMTX ยังตอบส่วนของภาพกลับมา แต่ไม่มีสตรีม (msid) อยู่ข้างใน */
const offersVideo = (peer: RTCPeerConnection) =>
  (peer.remoteDescription?.sdp ?? "").split(/^m=/m).some((part) => part.startsWith("video ") && /^a=msid:/m.test(part));

/** จบเมื่อเซิร์ฟเวอร์มีภาพให้ แต่ภาพมาไม่ถึงเครื่องนี้ ถ้าภาพมาแล้วจะไม่จบเลย */
async function videoMissing(peer: RTCPeerConnection, ended: () => boolean): Promise<void> {
  const start = Date.now();
  while (!ended()) {
    const video = (await statsOf(peer)).find((s) => s.type === "inbound-rtp" && s.kind === "video");
    if (video?.framesDecoded) break;
    if (Date.now() - start >= (video?.packetsReceived ? FIRST_FRAME_MS : FIRST_VIDEO_MS)) return;
    await wait(500);
  }
  await new Promise<never>(() => {});
}

type Watching = {
  stream: (stream: MediaStream) => void;
  lost?: () => void;
  retry?: () => void;
  /** บอกว่าผู้ไลฟ์ส่งภาพมาด้วยหรือมีแต่เสียง */
  hasVideo?: (hasVideo: boolean) => void;
};

/** ดูห้องและต่อใหม่ไปเรื่อย ๆ จนกว่า signal จะยกเลิก uncounted คือดูโดยไม่นับเป็นผู้ชม ความหมายอยู่ที่ MediaAction */
export async function keepWatching(roomId: string, signal: AbortSignal, on: Watching, uncounted?: "preview" | "peek"): Promise<void> {
  let tcp = false;
  while (!signal.aborted) {
    try {
      const access = await request<{ url: string; token: string }>(`/api/rooms/${roomId}/join${uncounted ? `?${uncounted}=1` : ""}`, {});
      const link = await watch(access.url, access.token, signal, tcp);
      let ended = false;
      const lost = new Promise<void>((resolve) => {
        onLost(link.peer, (wasConnected) => {
          if (!wasConnected) tcp = !tcp;
          resolve();
        });
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      const hasVideo = offersVideo(link.peer);
      on.hasVideo?.(hasVideo);
      on.stream(link.stream);
      // ถ้ามีแต่เสียง ต่อใหม่ก็ไม่ได้ภาพ เมื่อผู้ไลฟ์ส่งภาพมาใหม่ เซิร์ฟเวอร์จะตัดสายนี้เอง
      const missing = hasVideo ? connected(link.peer).then(() => videoMissing(link.peer, () => ended)).then(() => (tcp = !tcp)) : new Promise<never>(() => {});
      await Promise.race([lost, missing]);
      ended = true;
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

export const connected = (peer: RTCPeerConnection) =>
  new Promise<void>((resolve) => {
    const check = () => peer.connectionState === "connected" && resolve();
    peer.addEventListener("connectionstatechange", check);
    check();
  });

/** เรียก callback ครั้งเดียวเมื่อการเชื่อมต่อใช้ไม่ได้แล้ว หรือต่อไม่สำเร็จเสียที */
export function onLost(peer: RTCPeerConnection, callback: (wasConnected: boolean) => void): void {
  let wasConnected = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const giveUp = setTimeout(() => lost(), CONNECT_MS);
  const lost = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(giveUp);
    callback(wasConnected);
  };
  const check = () => {
    clearTimeout(timer);
    wasConnected ||= peer.connectionState === "connected";
    if (peer.connectionState === "connected" || peer.connectionState === "closed") clearTimeout(giveUp);
    if (peer.connectionState === "failed") lost();
    // disconnected มักกลับมาเองเมื่อสลับเสาหรือ Wi-Fi จึงรอก่อน
    if (peer.connectionState === "disconnected") timer = setTimeout(lost, 4000);
  };
  peer.addEventListener("connectionstatechange", check);
  check();
}
