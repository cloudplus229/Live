"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client";
import type { Room } from "@/lib/rooms";
import { keepWatching } from "@/lib/webrtc";
import { Audience } from "./audience";
import { AutoRefresh } from "./auto-refresh";
import { CoinSheet } from "./coin-sheet";
import { FollowButton } from "./follow-button";
import { GiftBar } from "./gift-bar";
import { GiftSheet } from "./gift-sheet";
import { Icon } from "./icons";
import { RoomFeed } from "./room-feed";
import { ShareButton } from "./share-button";
import { useDesktop } from "./use-desktop";
import { useSound } from "./use-sound";
import { VolumeControl } from "./volume-control";
import "./watch.css";

export function ViewerStage({ initial, viewer, following }: { initial: Room; following: boolean; viewer: "guest" | "member" | "host" }) {
  const video = useRef<HTMLVideoElement>(null);
  const [room, setRoom] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [soundOnly, setSoundOnly] = useState(false);
  const [wide, setWide] = useState(false);
  const [sheet, setSheet] = useState<{ kind: "gift"; gift?: string } | { kind: "coins" } | null>(null);
  const desktop = useDesktop();
  const sound = useSound(video, desktop);
  const { block } = sound;
  const ended = room.status === "ended";
  const id = initial.id;

  useEffect(() => {
    if (ended) return;
    const poll = setInterval(async () => {
      const result = await request<{ room: Room }>(`/api/rooms/${id}`).catch(() => null);
      if (result) setRoom(result.room);
    }, 5000);
    return () => clearInterval(poll);
  }, [id, ended]);

  useEffect(() => {
    if (ended) return;
    const control = new AbortController();
    const { signal } = control;
    const element = video.current!;

    async function play(stream: MediaStream) {
      element.srcObject = stream;
      try {
        await element.play();
      } catch {
        if (signal.aborted) return;
        // เบราว์เซอร์มือถือไม่ให้เปิดเสียงเองจนกว่าผู้ใช้จะแตะ จึงเริ่มแบบไม่มีเสียงก่อน
        block();
        await element.play().catch(() => {});
      }
    }

    void keepWatching(id, signal, { stream: (stream) => void play(stream), hasVideo: (has) => setSoundOnly(!has), lost: () => setStalled(true), retry: () => setPlaying(false) });
    const leave = () => control.abort();
    // กลับมาด้วยปุ่มย้อนกลับ หน้าอาจถูกคืนจากแคชทั้งที่ปิดวิดีโอไปแล้ว
    const restore = (e: PageTransitionEvent) => e.persisted && window.location.reload();
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", restore);
      control.abort();
      element.srcObject = null;
    };
  }, [id, ended, block]);

  // เมื่อผู้ไลฟ์หายไปกะทันหัน เซิร์ฟเวอร์ใช้เวลาราวครึ่งนาทีกว่าจะรู้ จึงดูจากภาพที่หยุดเดินแทน
  useEffect(() => {
    if (ended) return;
    let last = 0;
    let still = 0;
    const timer = setInterval(() => {
      const frames = video.current?.getVideoPlaybackQuality().totalVideoFrames ?? 0;
      still = frames === last ? still + 1 : 0;
      last = frames;
      if (still === 0 && frames > 0) {
        setPlaying(true);
        setStalled(false);
      } else if (still === 4) {
        setPlaying(false);
        if (frames > 0) setStalled(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [ended]);

  return (
    <main className={`stage watch${ended ? " over no-bar" : viewer === "host" ? " no-bar" : ""}`}>
      {/* รายการในแถบข้างและไลฟ์ที่แนะนำมีเฉพาะบนคอม */}
      {desktop && <AutoRefresh seconds={30} />}
      <video ref={video} className={wide ? "wide" : undefined} autoPlay playsInline onPlaying={(e) => setPlaying(e.currentTarget.videoWidth > 0)} onResize={(e) => setWide(e.currentTarget.videoWidth > e.currentTarget.videoHeight)} aria-label={`ไลฟ์ของ ${room.hostName}`} />
      {ended ? (
        <div className="center">
          <h1>ไลฟ์นี้จบแล้ว</h1>
          <p className="muted">{room.hostName} · {room.title}</p>
          <Link className="primary" href="/">ดูห้องอื่น</Link>
        </div>
      ) : (
        !playing && <div className="center" role="status"><p>{stalled || !room.online ? "สัญญาณผู้ไลฟ์หลุด รอสักครู่" : soundOnly ? "ผู้ไลฟ์ส่งมาแต่เสียง รอภาพสักครู่" : "กำลังต่อภาพ"}</p></div>
      )}
      <div className="top">
        <span className="pill"><span>{room.hostName}</span></span>
        {viewer !== "host" && <FollowButton hostId={room.hostId} initial={following} loginNext={viewer === "guest" ? `/room/${id}` : undefined} />}
        {desktop && <ShareButton />}
        <span className="grow" />
        {!ended && <span className="pill viewers"><Icon name="eye" size={17} /><span aria-label="จำนวนผู้ชม">{room.viewers.toLocaleString("th-TH")}</span></span>}
        <Link className="round leave" href="/" aria-label="ออกจากห้อง"><Icon name="close" /></Link>
      </div>
      {!ended && (
        <>
          <p className="pill under-top"><span>{room.title}</span></p>
          {desktop && <Audience room={room} />}
          <RoomFeed
            roomId={id}
            canChat={viewer !== "guest"}
            panel={desktop}
            above={(desktop ? sound.blocked : sound.muted) && (playing || soundOnly) && <button className="primary unmute" onClick={() => sound.change({ muted: false })}>แตะเพื่อเปิดเสียง</button>}
            beside={viewer !== "host" && <button className="round gift-button" onClick={() => setSheet({ kind: "gift" })} aria-label="เลือกของขวัญ"><Icon name="gift" /></button>}
          />
          {desktop && <VolumeControl sound={sound} />}
          {desktop && viewer !== "host" && <GiftBar onGift={(gift) => setSheet({ kind: "gift", gift })} onCoins={() => setSheet({ kind: "coins" })} />}
          {sheet?.kind === "gift" && <GiftSheet key={sheet.gift} roomId={id} gift={sheet.gift} onClose={() => setSheet(null)} />}
          {sheet?.kind === "coins" && <CoinSheet roomId={id} onClose={() => setSheet(null)} />}
        </>
      )}
    </main>
  );
}
