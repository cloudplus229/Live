"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock, message, request, RequestError, wait } from "@/lib/client";
import { removeCover, sendCover, snapshot } from "@/lib/cover";
import type { Room } from "@/lib/rooms";
import type { Supporter } from "@/lib/wallet";
import { CATEGORIES } from "@/lib/validate";
import { onLost, publish, type Connection } from "@/lib/webrtc";
import { Audience } from "./audience";
import { CoverPicker, type Cover } from "./cover-picker";
import { Icon } from "./icons";
import { ReceivedGifts } from "./received-gifts";
import { RoomFeed } from "./room-feed";
import { useDesktop } from "./use-desktop";
import "./watch.css";

type Facing = "user" | "environment";
type Resume = { id: string; title: string; category: string; coverUrl?: string } | null;

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "เบราว์เซอร์ยังไม่อนุญาตกล้องและไมค์ เปิดสิทธิ์ในการตั้งค่าเว็บไซต์แล้วลองใหม่";
  if (name === "NotFoundError") return "ไม่พบกล้องหรือไมค์ในเครื่องนี้";
  if (name === "NotReadableError") return "มีแอปอื่นใช้กล้องอยู่ ปิดแอปนั้นแล้วลองใหม่";
  return "เปิดกล้องไม่ได้ ลองใหม่อีกครั้ง";
}

const videoFor = (facing: Facing): MediaTrackConstraints => ({ facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } });

const COVER_EVERY_MS = 20_000;

export function HostStage({ resume }: { resume: Resume }) {
  const video = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream | null>(null);
  const connection = useRef<Connection | null>(null);
  const session = useRef<AbortController | null>(null);
  const draft = useRef<string | null>(null);

  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<Facing>("user");
  const [title, setTitle] = useState(resume?.title ?? "");
  const [category, setCategory] = useState(resume?.category ?? CATEGORIES[0]);
  const [cover, setCover] = useState<Cover>(resume?.coverUrl ? { url: resume.coverUrl } : null);
  // เซิร์ฟเวอร์มีรูปที่ผู้ไลฟ์เลือกอยู่แล้วหรือไม่
  const coverSaved = useRef(!!resume?.coverUrl);
  const [phase, setPhase] = useState<"setup" | "starting" | "live" | "ended">("setup");
  const [connected, setConnected] = useState(false);
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [listing, setListing] = useState(false);
  const [giftCount, setGiftCount] = useState(0);
  const [error, setError] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [supporters, setSupporters] = useState<Supporter[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const desktop = useDesktop();

  const openCamera = useCallback(async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("ต้องเปิดเว็บผ่าน HTTPS จึงจะใช้กล้องได้");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoFor("user"),
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      media.current?.getTracks().forEach((t) => t.stop());
      media.current = stream;
      if (video.current) video.current.srcObject = stream;
      setReady(true);
      return stream;
    } catch (e) {
      setError(cameraError(e));
    }
  }, []);

  useEffect(() => {
    let gone = false;
    void openCamera().then((stream) => gone && stream?.getTracks().forEach((t) => t.stop()));
    // ปิดแท็บหรือโหลดใหม่ ให้เซิร์ฟเวอร์รู้ทันทีว่าภาพหยุดแล้ว
    const leave = () => connection.current?.close();
    window.addEventListener("pagehide", leave);
    return () => {
      gone = true;
      window.removeEventListener("pagehide", leave);
      session.current?.abort();
      connection.current?.close();
      media.current?.getTracks().forEach((t) => t.stop());
    };
  }, [openCamera]);

  // ระหว่างไลฟ์ อ่านจำนวนผู้ชมและสถานะห้อง กันหน้าจอดับ และเตือนก่อนปิดหน้า
  const roomId = room?.id;
  useEffect(() => {
    if (phase !== "live" || !roomId) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      const result = await request<{ room: Room }>(`/api/rooms/${roomId}`).catch(() => null);
      if (!result || session.current?.signal.aborted) return;
      setRoom(result.room);
      if (result.room.status === "ended") finish();
    }, 5000);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    let lock: WakeLockSentinel | undefined;
    const keepAwake = () => {
      if (document.visibilityState === "visible") void navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    };
    keepAwake();
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => {});
    };
  }, [phase, roomId]);

  // ถ้าผู้ไลฟ์ไม่ได้เลือกรูปหน้าปก ส่งภาพจากกล้องเป็นระยะ หยุดเมื่อปิดกล้องเพราะภาพจะเป็นสีดำ
  const automatic = !cover;
  useEffect(() => {
    if (phase !== "live" || !roomId || !camera || !automatic) return;
    const send = async () => {
      const image = video.current && (await snapshot(video.current));
      if (image) await sendCover(roomId, image, false).catch(() => {});
    };
    const first = setTimeout(send, 1000);
    const timer = setInterval(send, COVER_EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [phase, roomId, camera, automatic]);

  useEffect(() => {
    if (phase !== "ended" || !roomId) return;
    request<{ supporters: Supporter[] }>(`/api/rooms/${roomId}/supporters`).then((r) => setSupporters(r.supporters), () => {});
  }, [phase, roomId]);

  function finish() {
    session.current?.abort();
    connection.current?.close();
    connection.current = null;
    media.current?.getTracks().forEach((t) => t.stop());
    setConfirming(false);
    setPhase("ended");
  }

  async function connect(id: string, signal: AbortSignal) {
    const access = await request<{ url: string; token: string }>(`/api/rooms/${id}/start`, {});
    const link = await publish(access.url, access.token, media.current!, signal);
    connection.current = link;
    link.peer.addEventListener("connectionstatechange", () => connection.current === link && setConnected(link.peer.connectionState === "connected"));
    onLost(link.peer, () => {
      if (signal.aborted || connection.current !== link) return;
      link.close();
      setConnected(false);
      void reconnect(id, signal);
    });
  }

  async function reconnect(id: string, signal: AbortSignal) {
    while (!signal.aborted) {
      try {
        return await connect(id, signal);
      } catch (e) {
        if (signal.aborted) return;
        // ห้องถูกปิดหรือหมดสิทธิ์แล้ว ต่อใหม่ไปก็ไม่สำเร็จ
        if (e instanceof RequestError && [401, 403, 404, 409].includes(e.status)) return finish();
        await wait(2000);
      }
    }
  }

  async function start() {
    setPhase("starting");
    setError("");
    const control = new AbortController();
    session.current = control;
    try {
      const id = resume?.id ?? draft.current ?? (await request<{ id: string }>("/api/rooms", { title, category })).id;
      if (!resume) draft.current = id;
      if (cover?.image) {
        await sendCover(id, cover.image, true);
        coverSaved.current = true;
      } else if (!cover && coverSaved.current) {
        await removeCover(id);
        coverSaved.current = false;
      }
      await connect(id, control.signal);
      setRoom((await request<{ room: Room }>(`/api/rooms/${id}`)).room);
      setNow(Date.now());
      setPhase("live");
    } catch (e) {
      control.abort();
      connection.current?.close();
      connection.current = null;
      if (control.signal.aborted && !video.current) return;
      setError(message(e));
      setPhase("setup");
    }
  }

  async function end() {
    try {
      const result = await request<{ room: Room }>(`/api/rooms/${room!.id}/end`, {});
      setRoom(result.room);
      finish();
    } catch (e) {
      setConfirming(false);
      setError(message(e));
    }
  }

  function toggle(kind: "audio" | "video") {
    const on = kind === "audio" ? !mic : !camera;
    media.current?.getTracks().filter((t) => t.kind === kind).forEach((t) => (t.enabled = on));
    (kind === "audio" ? setMic : setCamera)(on);
  }

  async function flip() {
    const next: Facing = facing === "user" ? "environment" : "user";
    const old = media.current?.getVideoTracks()[0];
    if (!old) return;
    // มือถือหลายรุ่นเปิดสองกล้องพร้อมกันไม่ได้ จึงต้องปิดตัวเดิมก่อน
    old.stop();
    let used = next;
    const fresh =
      (await navigator.mediaDevices.getUserMedia({ video: videoFor(next) }).catch(() => null)) ??
      (await navigator.mediaDevices.getUserMedia({ video: videoFor((used = facing)) }).catch(() => null));
    const track = fresh?.getVideoTracks()[0];
    if (!track) return setError("สลับกล้องไม่ได้ ลองใหม่อีกครั้ง");
    track.enabled = camera;
    const stream = new MediaStream([track, ...media.current!.getAudioTracks()]);
    media.current = stream;
    if (video.current) video.current.srcObject = stream;
    await connection.current?.peer.getSenders().find((s) => s.track?.kind === "video" || s.track === old)?.replaceTrack(track);
    setFacing(used);
  }

  if (phase === "ended") {
    const seconds = room?.startedAt ? (new Date(room.endedAt ?? now).getTime() - new Date(room.startedAt).getTime()) / 1000 : 0;
    return (
      <main className="page">
        <h1>จบไลฟ์แล้ว</h1>
        <p className="muted">{room?.title}</p>
        <dl className="stats">
          <div><dt>เวลาไลฟ์</dt><dd>{clock(seconds)}</dd></div>
          <div><dt>ผู้ชมพร้อมกันสูงสุด</dt><dd>{(room?.peakViewers ?? 0).toLocaleString("th-TH")} คน</dd></div>
          <div><dt>เพชรที่ได้รับ</dt><dd>{(room?.diamonds ?? 0).toLocaleString("th-TH")}</dd></div>
        </dl>
        {supporters.length > 0 && (
          <section>
            <h2>ผู้สนับสนุนสูงสุด</h2>
            <ol className="supporters">{supporters.map((s, i) => <li key={i}><span>{s.name}</span><strong>{s.coins.toLocaleString("th-TH")} เหรียญ</strong></li>)}</ol>
          </section>
        )}
        {room && room.diamonds > 0 && (
          <section>
            <h2>ของขวัญที่ได้รับ</h2>
            <ReceivedGifts roomId={room.id} />
          </section>
        )}
        <span className="grow" />
        {/* โหลดหน้าใหม่ทั้งหน้าเพื่อเปิดกล้องและเริ่มห้องใหม่ */}
        <a className="primary" href="/go-live">ไลฟ์อีกครั้ง</a>
        <Link className="secondary" href="/">กลับหน้ารวม</Link>
      </main>
    );
  }

  return (
    <main className={`stage watch no-bar hosting${phase === "live" ? "" : " setup"}`}>
      <video ref={video} className={facing === "user" ? "mirror" : undefined} autoPlay playsInline muted aria-label="ภาพจากกล้องของคุณ" />
      {phase === "live" ? (
        <>
          <div className="top">
            <span className="pill live">{connected ? `ไลฟ์ ${clock((now - new Date(room!.startedAt!).getTime()) / 1000)}` : "กำลังต่อสัญญาณ"}</span>
            <span className="pill viewers"><Icon name="eye" size={17} /><span aria-label="จำนวนผู้ชม">{room!.viewers.toLocaleString("th-TH")}</span></span>
            <span className="grow" />
            <button className="pill" onClick={() => setConfirming(true)}>จบไลฟ์</button>
          </div>
          <button className="pill under-top" onClick={() => setListing(true)}><Icon name="gift" size={18} /><span aria-label="เพชรที่ได้รับ">{room!.diamonds.toLocaleString("th-TH")} เพชร</span><span>ดูของขวัญ</span></button>
          {desktop && <Audience room={room!} />}
          <RoomFeed roomId={room!.id} canChat panel={desktop} onGift={(gift) => { setGiftCount((n) => n + 1); setRoom((r) => r && { ...r, diamonds: Math.max(r.diamonds, gift.roomDiamonds) }); }}>
            {error && <p role="alert">{error}</p>}
            <div className="controls">
              <button aria-pressed={mic} onClick={() => toggle("audio")}>{mic ? "ปิดไมค์" : "เปิดไมค์"}</button>
              <button aria-pressed={camera} onClick={() => toggle("video")}>{camera ? "ปิดกล้อง" : "เปิดกล้อง"}</button>
              <button onClick={flip}>สลับกล้อง</button>
            </div>
          </RoomFeed>
          {listing && (
            <section className="sheet form" aria-label="รายการของขวัญ">
              <div className="row between">
                <h2>ของขวัญที่ได้รับ</h2>
                <button className="round" onClick={() => setListing(false)} aria-label="ปิด"><Icon name="close" /></button>
              </div>
              <ReceivedGifts roomId={room!.id} count={giftCount} />
            </section>
          )}
          {confirming && (
            <section className="sheet form" aria-label="ยืนยันจบไลฟ์">
              <h2>จบไลฟ์ตอนนี้ไหม</h2>
              <p className="muted">ผู้ชมทุกคนจะออกจากห้องทันที</p>
              <div className="row">
                <button className="secondary grow" onClick={() => setConfirming(false)}>ไลฟ์ต่อ</button>
                <button className="primary grow" onClick={end}>จบไลฟ์</button>
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="top">
            <h1 className="pill" style={{ fontSize: 18 }}>{resume ? "ไลฟ์ค้างอยู่" : "เตรียมไลฟ์"}</h1>
            <span className="grow" />
            <button className="round" onClick={flip} disabled={!ready} aria-label="สลับกล้อง"><Icon name="flip" /></button>
            <Link className="round" href="/" aria-label="ยกเลิก"><Icon name="close" /></Link>
          </div>
          <form className="sheet form" onSubmit={(e) => { e.preventDefault(); void start(); }}>
            <label className="field"><span>ชื่อห้อง</span><input value={title} onChange={(e) => { setTitle(e.target.value); draft.current = null; }} required maxLength={50} disabled={!!resume} /></label>
            {!resume && (
              <div className="chips" role="group" aria-label="หมวด">
                {CATEGORIES.map((c) => <button key={c} type="button" className="chip" aria-pressed={c === category} onClick={() => { setCategory(c); draft.current = null; }}>{c}</button>)}
              </div>
            )}
            <CoverPicker cover={cover} disabled={phase === "starting"} onChange={setCover} />
            {error && <p className="error" role="alert">{error}</p>}
            {ready ? (
              <button className="primary" disabled={phase === "starting"}>{phase === "starting" ? "กำลังเริ่ม" : resume ? "ไลฟ์ต่อ" : "เริ่มไลฟ์"}</button>
            ) : (
              <button className="primary" type="button" onClick={openCamera}>เปิดกล้องและไมค์</button>
            )}
          </form>
        </>
      )}
    </main>
  );
}
