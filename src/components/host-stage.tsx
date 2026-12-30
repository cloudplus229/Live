"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock, message, request, RequestError, wait } from "@/lib/client";
import { removeCover, sendCover, snapshot } from "@/lib/cover";
import type { Room } from "@/lib/rooms";
import type { Supporter } from "@/lib/wallet";
import { CATEGORIES } from "@/lib/validate";
import { findVideoProblem, keepWatching, onLost, publish, type Connection, type PublishOptions, type VideoProblem } from "@/lib/webrtc";
import { Audience } from "./audience";
import { CoverPicker, type Cover } from "./cover-picker";
import { Icon } from "./icons";
import { ObsSetup } from "./obs-setup";
import { ReceivedGifts } from "./received-gifts";
import { RoomFeed } from "./room-feed";
import { useDesktop } from "./use-desktop";
import "./watch.css";

type Facing = "user" | "environment";
type Source = Room["source"];
type Resume = { room: Room; coverUrl?: string } | null;

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "เบราว์เซอร์ยังไม่อนุญาตกล้องและไมค์ เปิดสิทธิ์ในการตั้งค่าเว็บไซต์แล้วลองใหม่";
  if (name === "NotFoundError") return "ไม่พบกล้องหรือไมค์ในเครื่องนี้";
  if (name === "NotReadableError") return "มีแอปอื่นใช้กล้องอยู่ ปิดแอปนั้นแล้วลองใหม่";
  return "เปิดกล้องไม่ได้ ลองใหม่อีกครั้ง";
}

const videoFor = (facing: Facing): MediaTrackConstraints => ({ facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } });

/** บอกผู้ไลฟ์เมื่อลองทางสำรองแล้วภาพยังไม่ไป ไม่อย่างนั้นจะเห็นภาพตัวเองปกติทั้งที่ผู้ชมได้ยินแต่เสียง */
const VIDEO_PROBLEMS: Record<VideoProblem, string> = {
  camera: "กล้องไม่ส่งภาพ ผู้ชมได้ยินแต่เสียง ปิดแอปอื่นที่ใช้กล้องแล้วโหลดหน้านี้ใหม่",
  encoder: "เบราว์เซอร์แปลงภาพไม่ได้ ผู้ชมได้ยินแต่เสียง ลองปิดแท็บอื่นหรือใช้ Chrome รุ่นล่าสุด",
  network: "เครือข่ายนี้ปิดกั้นภาพ ผู้ชมได้ยินแต่เสียง ลองเปลี่ยนเน็ตหรือปิด VPN",
};
const VIDEO_TRIES = 3;

const COVER_EVERY_MS = 20_000;
const OBS_EVERY_MS = 2000;
/** จำไว้ในเครื่อง คนที่ใช้ OBS จะได้ไม่ถูกขอเปิดกล้องทุกครั้ง */
const SOURCE_KEY = "live-source";

export function HostStage({ resume }: { resume: Resume }) {
  const video = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream | null>(null);
  const connection = useRef<Connection | null>(null);
  const session = useRef<AbortController | null>(null);
  const draft = useRef<string | null>(null);

  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<Facing>("user");
  // ห้องที่ไลฟ์ผ่าน OBS ไม่ต้องเตรียมอะไร กลับเข้าหน้าคุมห้องได้เลย
  const resumeObs = resume?.room.source === "obs";
  const [source, setSource] = useState<Source | null>(resume?.room.source ?? null);
  const [title, setTitle] = useState(resume?.room.title ?? "");
  const [category, setCategory] = useState(resume?.room.category ?? CATEGORIES[0]);
  const [cover, setCover] = useState<Cover>(resume?.coverUrl ? { url: resume.coverUrl } : null);
  // เซิร์ฟเวอร์มีรูปที่ผู้ไลฟ์เลือกอยู่แล้วหรือไม่
  const coverSaved = useRef(!!resume?.coverUrl);
  const [phase, setPhase] = useState<"setup" | "starting" | "waiting" | "live" | "ended">(resumeObs ? "live" : "setup");
  const [connected, setConnected] = useState(false);
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [listing, setListing] = useState(false);
  const [giftCount, setGiftCount] = useState(0);
  const [error, setError] = useState("");
  const [videoProblem, setVideoProblem] = useState<VideoProblem | null>(null);
  // ทางสำรองที่ใช้ได้กับเครื่องและเครือข่ายนี้ จำไว้ใช้เมื่อต้องต่อสัญญาณใหม่
  const publishOptions = useRef<PublishOptions>({});
  const [room, setRoom] = useState<Room | null>(resumeObs ? resume.room : null);
  const [supporters, setSupporters] = useState<Supporter[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [wide, setWide] = useState(false);
  const desktop = useDesktop();
  const obs = source === "obs";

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
    if (!source) setSource(localStorage.getItem(SOURCE_KEY) === "obs" ? "obs" : "camera");
    if (source !== "camera") return;
    let gone = false;
    const close = () => {
      media.current?.getTracks().forEach((t) => t.stop());
      media.current = null;
      if (video.current) video.current.srcObject = null;
      setReady(false);
    };
    // กล้องอาจเพิ่งเปิดเสร็จหลังเปลี่ยนไปใช้ OBS หรือออกจากหน้าแล้ว
    void openCamera().then(() => gone && close());
    return () => {
      gone = true;
      close();
    };
  }, [openCamera, source]);

  useEffect(() => {
    // ปิดแท็บหรือโหลดใหม่ ให้เซิร์ฟเวอร์รู้ทันทีว่าภาพหยุดแล้ว
    const leave = () => connection.current?.close();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      session.current?.abort();
      connection.current?.close();
    };
  }, []);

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
      // OBS ต่อวิดีโอไม่สำเร็จ ห้องจึงกลับไปรอใหม่
      if (result.room.status === "preparing") setPhase("waiting");
    }, 5000);
    // ปิดหน้านี้แล้วภาพจาก OBS ยังไปต่อ จึงไม่ต้องเตือน
    const warn = (e: BeforeUnloadEvent) => !obs && e.preventDefault();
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
  }, [phase, roomId, obs]);

  // รอ OBS และบอกเซิร์ฟเวอร์เป็นระยะว่ายังรออยู่
  useEffect(() => {
    if (phase !== "waiting" || !roomId) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        const result = await request<{ room: Room }>(`/api/rooms/${roomId}/obs`, {});
        if (gone) return;
        setError("");
        if (result.room.status === "live") return goOnAir(result.room);
      } catch (e) {
        if (gone) return;
        setError(message(e));
      }
      timer = setTimeout(check, OBS_EVERY_MS);
    };
    timer = setTimeout(check, OBS_EVERY_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [phase, roomId]);

  // ไลฟ์ผ่าน OBS หน้านี้เล่นภาพที่เซิร์ฟเวอร์ได้รับ ผู้ไลฟ์จะได้เห็นแบบเดียวกับผู้ชม
  useEffect(() => {
    if (phase !== "live" || !roomId || !obs) return;
    const control = new AbortController();
    void keepWatching(
      roomId,
      control.signal,
      {
        stream: (stream) => {
          if (!video.current) return;
          video.current.srcObject = stream;
          void video.current.play().catch(() => {});
        },
        lost: () => setConnected(false),
      },
      "preview",
    );
    const element = video.current;
    const leave = () => control.abort();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      control.abort();
      setConnected(false);
      if (element) element.srcObject = null;
    };
  }, [phase, roomId, obs]);

  // ถ้าผู้ไลฟ์ไม่ได้เลือกรูปหน้าปก ส่งภาพจากกล้องเป็นระยะ หยุดเมื่อปิดกล้องเพราะภาพจะเป็นสีดำ
  const automatic = !cover;
  useEffect(() => {
    if (phase !== "live" || !roomId || !camera || !automatic || (obs && !connected)) return;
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
  }, [phase, roomId, camera, automatic, obs, connected]);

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

  async function connect(id: string, signal: AbortSignal, tries = 0) {
    const access = await request<{ url: string; token: string }>(`/api/rooms/${id}/start`, {});
    const link = await publish(access.url, access.token, media.current!, signal, publishOptions.current);
    connection.current = link;
    let checked = false;
    const update = () => {
      if (connection.current !== link) return;
      const up = link.peer.connectionState === "connected";
      setConnected(up);
      if (up && !checked) {
        checked = true;
        void checkVideo(id, signal, link, tries);
      }
    };
    link.peer.addEventListener("connectionstatechange", update);
    update();
    onLost(link.peer, (wasConnected) => {
      if (signal.aborted || connection.current !== link) return;
      // ต่อผ่าน UDP ไม่สำเร็จให้ลอง TCP แล้วสลับกันไปจนกว่าจะได้
      if (!wasConnected) publishOptions.current = { ...publishOptions.current, tcp: !publishOptions.current.tcp };
      link.close();
      setConnected(false);
      void reconnect(id, signal, tries);
    });
  }

  /** ต่อสำเร็จแล้วแต่เซิร์ฟเวอร์อาจได้แค่เสียง ถ้าเป็นอย่างนั้นให้เปลี่ยนวิธีส่งแล้วต่อใหม่เอง */
  async function checkVideo(id: string, signal: AbortSignal, link: Connection, tries: number) {
    const problem = await findVideoProblem(link.peer, signal);
    if (signal.aborted || connection.current !== link || link.peer.connectionState !== "connected") return;
    if (!problem) return setVideoProblem(null);
    console.warn(`ภาพไปไม่ถึงเซิร์ฟเวอร์ (${problem}) ครั้งที่ ${tries + 1}`);
    if (tries + 1 >= VIDEO_TRIES) return setVideoProblem(problem);
    if (problem === "network") publishOptions.current = { ...publishOptions.current, tcp: true };
    if (problem === "encoder") publishOptions.current = { ...publishOptions.current, otherCodec: true };
    if (problem === "camera") {
      const used = await swapCamera(facing);
      if (used) setFacing(used);
    }
    if (signal.aborted || connection.current !== link) return;
    connection.current = null;
    link.close();
    setConnected(false);
    await reconnect(id, signal, tries + 1);
  }

  async function reconnect(id: string, signal: AbortSignal, tries = 0) {
    while (!signal.aborted) {
      try {
        return await connect(id, signal, tries);
      } catch (e) {
        if (signal.aborted) return;
        // ห้องถูกปิดหรือหมดสิทธิ์แล้ว ต่อใหม่ไปก็ไม่สำเร็จ
        if (e instanceof RequestError && [401, 403, 404, 409].includes(e.status)) return finish();
        await wait(2000);
      }
    }
  }

  function goOnAir(live: Room) {
    setRoom(live);
    setNow(Date.now());
    setError("");
    setPhase("live");
  }

  function choose(next: Source) {
    setSource(next);
    setError("");
    localStorage.setItem(SOURCE_KEY, next);
  }

  async function stopWaiting() {
    try {
      const result = await request<{ room: Room }>(`/api/rooms/${room!.id}/obs`, undefined, "DELETE");
      // OBS อาจต่อเข้ามาพอดีตอนกดกลับ
      if (result.room.status === "live") return goOnAir(result.room);
      setError("");
      setPhase("setup");
    } catch (e) {
      setError(message(e));
    }
  }

  async function start() {
    setPhase("starting");
    setError("");
    const control = new AbortController();
    session.current = control;
    try {
      const id = resume?.room.id ?? draft.current ?? (await request<{ id: string }>("/api/rooms", { title, category })).id;
      if (!resume) draft.current = id;
      if (cover?.image) {
        await sendCover(id, cover.image, true);
        coverSaved.current = true;
      } else if (!cover && coverSaved.current) {
        await removeCover(id);
        coverSaved.current = false;
      }
      if (obs) {
        const result = await request<{ room: Room }>(`/api/rooms/${id}/obs`, {});
        if (result.room.status === "live") return goOnAir(result.room);
        setRoom(result.room);
        return setPhase("waiting");
      }
      await connect(id, control.signal);
      goOnAir((await request<{ room: Room }>(`/api/rooms/${id}`)).room);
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

  /** เปิดกล้องใหม่ คืนกล้องที่ได้จริง หรือ null เมื่อเปิดไม่ได้เลย */
  async function swapCamera(next: Facing): Promise<Facing | null> {
    const old = media.current?.getVideoTracks()[0];
    if (!old) return null;
    // มือถือหลายรุ่นเปิดสองกล้องพร้อมกันไม่ได้ จึงต้องปิดตัวเดิมก่อน
    old.stop();
    let used = next;
    const fresh =
      (await navigator.mediaDevices.getUserMedia({ video: videoFor(next) }).catch(() => null)) ??
      (await navigator.mediaDevices.getUserMedia({ video: videoFor((used = facing)) }).catch(() => null));
    const track = fresh?.getVideoTracks()[0];
    if (!track) return null;
    if (!media.current) {
      // ออกจากหน้านี้ไปแล้วระหว่างรอกล้อง
      track.stop();
      return null;
    }
    track.enabled = old.enabled;
    const stream = new MediaStream([track, ...media.current.getAudioTracks()]);
    media.current = stream;
    if (video.current) video.current.srcObject = stream;
    await connection.current?.peer.getSenders().find((s) => s.track?.kind === "video" || s.track === old)?.replaceTrack(track);
    return used;
  }

  async function flip() {
    const used = await swapCamera(facing === "user" ? "environment" : "user");
    if (used) setFacing(used);
    else setError("สลับกล้องไม่ได้ ลองใหม่อีกครั้ง");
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
      {/* key สร้าง video ใหม่เมื่อเปลี่ยนแหล่งภาพ ภาพสุดท้ายจากกล้องจะได้ไม่ค้าง */}
      <video
        key={obs ? "obs" : "camera"}
        ref={video}
        className={obs ? (wide ? "wide" : undefined) : facing === "user" ? "mirror" : undefined}
        autoPlay
        playsInline
        muted
        onPlaying={() => obs && phase === "live" && setConnected(true)}
        onResize={(e) => setWide(e.currentTarget.videoWidth > e.currentTarget.videoHeight)}
        aria-label={obs ? "ภาพจาก OBS" : "ภาพจากกล้องของคุณ"}
      />
      {obs && !connected && (
        <div className="center">
          <p>{phase !== "live" ? "ภาพจาก OBS จะขึ้นตรงนี้เมื่อเริ่มไลฟ์" : room?.online ? "กำลังต่อภาพจาก OBS" : "ไม่มีสัญญาณจาก OBS ถ้าหายเกิน 1 นาที ไลฟ์จะจบเอง"}</p>
        </div>
      )}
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
            {(error || videoProblem) && <p role="alert">{error || VIDEO_PROBLEMS[videoProblem!]}</p>}
            {!obs && <div className="controls">
              <button aria-pressed={mic} onClick={() => toggle("audio")}>{mic ? "ปิดไมค์" : "เปิดไมค์"}</button>
              <button aria-pressed={camera} onClick={() => toggle("video")}>{camera ? "ปิดกล้อง" : "เปิดกล้อง"}</button>
              <button onClick={flip}>สลับกล้อง</button>
            </div>}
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
              <p className="muted">ผู้ชมทุกคนจะออกจากห้องทันที{obs && " แล้วกด Stop Streaming ใน OBS ด้วย"}</p>
              <div className="row">
                <button className="secondary grow" onClick={() => setConfirming(false)}>ไลฟ์ต่อ</button>
                <button className="primary grow" onClick={end}>จบไลฟ์</button>
              </div>
            </section>
          )}
        </>
      ) : phase === "waiting" ? (
        <>
          <div className="top">
            <h1 className="pill" style={{ fontSize: 18 }}>รอ OBS</h1>
          </div>
          <section className="sheet form" aria-label="รอ OBS">
            <div role="status">
              <h2>กด Start Streaming ใน OBS</h2>
              <p className="muted">ไลฟ์จะเริ่มทันทีเมื่อ OBS ต่อเข้ามา เปิดหน้านี้ค้างไว้</p>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="secondary" onClick={stopWaiting}>กลับไปแก้ห้อง</button>
            <ObsSetup />
          </section>
        </>
      ) : (
        <>
          <div className="top">
            <h1 className="pill" style={{ fontSize: 18 }}>{resume ? "ไลฟ์ค้างอยู่" : "เตรียมไลฟ์"}</h1>
            <span className="grow" />
            {!obs && <button className="round" onClick={flip} disabled={!ready} aria-label="สลับกล้อง"><Icon name="flip" /></button>}
            <Link className="round" href="/" aria-label="ยกเลิก"><Icon name="close" /></Link>
          </div>
          <form className="sheet form" onSubmit={(e) => { e.preventDefault(); void start(); }}>
            {!resume && (
              <div className="chips" role="group" aria-label="ไลฟ์ด้วย">
                <button type="button" className="chip" aria-pressed={!obs} disabled={phase === "starting"} onClick={() => choose("camera")}>กล้องเครื่องนี้</button>
                <button type="button" className="chip" aria-pressed={obs} disabled={phase === "starting"} onClick={() => choose("obs")}>โปรแกรม OBS</button>
              </div>
            )}
            <label className="field"><span>ชื่อห้อง</span><input value={title} onChange={(e) => { setTitle(e.target.value); draft.current = null; }} required maxLength={50} disabled={!!resume} /></label>
            {!resume && (
              <div className="chips" role="group" aria-label="หมวด">
                {CATEGORIES.map((c) => <button key={c} type="button" className="chip" aria-pressed={c === category} onClick={() => { setCategory(c); draft.current = null; }}>{c}</button>)}
              </div>
            )}
            <CoverPicker cover={cover} disabled={phase === "starting"} onChange={setCover} />
            {error && <p className="error" role="alert">{error}</p>}
            {ready || obs ? (
              <button className="primary" disabled={phase === "starting"}>{phase === "starting" ? "กำลังเริ่ม" : obs ? "ต่อไป" : resume ? "ไลฟ์ต่อ" : "เริ่มไลฟ์"}</button>
            ) : (
              <button className="primary" type="button" onClick={openCamera}>เปิดกล้องและไมค์</button>
            )}
          </form>
        </>
      )}
    </main>
  );
}
