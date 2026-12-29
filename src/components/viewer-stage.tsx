"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { request, wait } from "@/lib/client";
import type { Room } from "@/lib/rooms";
import { onLost, watch } from "@/lib/webrtc";
import { GiftSheet } from "./gift-sheet";
import { Icon } from "./icons";
import { RoomFeed } from "./room-feed";

export function ViewerStage({ initial, viewer }: { initial: Room; viewer: "guest" | "member" | "host" }) {
  const video = useRef<HTMLVideoElement>(null);
  const [room, setRoom] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [silent, setSilent] = useState(false);
  const [gifting, setGifting] = useState(false);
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
        element.muted = true;
        setSilent(true);
        await element.play().catch(() => {});
      }
    }

    // ต่อใหม่ไปเรื่อย ๆ จนกว่าห้องจะจบหรือผู้ชมออก
    async function run() {
      while (!signal.aborted) {
        try {
          const access = await request<{ url: string; token: string }>(`/api/rooms/${id}/join`, {});
          const link = await watch(access.url, access.token, signal);
          const lost = new Promise<void>((resolve) => {
            onLost(link.peer, resolve);
            signal.addEventListener("abort", () => resolve(), { once: true });
          });
          void play(link.stream);
          await lost;
          setStalled(true);
          link.close();
        } catch {
          // ผู้ไลฟ์อาจยังไม่ส่งภาพ หรือเน็ตหลุด
        }
        if (signal.aborted) return;
        setPlaying(false);
        await wait(1500);
      }
    }
    void run();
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
  }, [id, ended]);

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

  function unmute() {
    if (!video.current) return;
    video.current.muted = false;
    void video.current.play();
    setSilent(false);
  }

  return (
    <main className="stage">
      <video ref={video} autoPlay playsInline onPlaying={() => setPlaying(true)} aria-label={`ไลฟ์ของ ${room.hostName}`} />
      {ended ? (
        <div className="center">
          <h1>ไลฟ์นี้จบแล้ว</h1>
          <p className="muted">{room.hostName} · {room.title}</p>
          <Link className="primary" href="/">ดูห้องอื่น</Link>
        </div>
      ) : (
        !playing && <div className="center" role="status"><p>{stalled || !room.online ? "สัญญาณผู้ไลฟ์หลุด รอสักครู่" : "กำลังต่อภาพ"}</p></div>
      )}
      <div className="top">
        <span className="pill"><span>{room.hostName}</span></span>
        <span className="grow" />
        {!ended && <span className="pill"><Icon name="eye" size={17} /><span aria-label="จำนวนผู้ชม">{room.viewers.toLocaleString("th-TH")}</span></span>}
        <Link className="round" href="/" aria-label="ออกจากห้อง"><Icon name="close" /></Link>
      </div>
      {!ended && (
        <>
          <p className="pill under-top"><span>{room.title}</span></p>
          <RoomFeed
            roomId={id}
            canChat={viewer !== "guest"}
            above={silent && playing && <button className="primary" onClick={unmute}>แตะเพื่อเปิดเสียง</button>}
            beside={viewer !== "host" && <button className="round gift-button" onClick={() => setGifting(true)} aria-label="เลือกของขวัญ"><Icon name="gift" /></button>}
          />
        </>
      )}
      {!ended && gifting && <GiftSheet roomId={id} onClose={() => setGifting(false)} />}
    </main>
  );
}
