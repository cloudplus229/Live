"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Room } from "@/lib/rooms";
import { keepWatching } from "@/lib/webrtc";
import { Icon } from "./icons";
import { coverUrl, initial } from "./room-card";
import { useDesktop } from "./use-desktop";

/** ไลฟ์เด่นบนจอคอม เล่นภาพจริงแบบไม่มีเสียง บนโทรศัพท์จะไม่ต่อวิดีโอเลย */
export function Featured({ rooms }: { rooms: Room[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [chosen, setChosen] = useState(rooms[0].id);
  const desktop = useDesktop();
  const [visible, setVisible] = useState(false);
  const active = desktop && visible;
  const [playing, setPlaying] = useState(false);
  // ห้องที่เลือกอาจจบไปแล้วหลังรายการอัปเดต
  const index = Math.max(0, rooms.findIndex((r) => r.id === chosen));
  const room = rooms[index];
  const cover = coverUrl(room) ?? room.hostAvatar;
  const [soundOnly, setSoundOnly] = useState(false);

  // จำห้องที่กำลังแสดงไว้ เพื่อไม่ให้สลับเองเมื่ออันดับเปลี่ยน
  useEffect(() => setChosen(room.id), [room.id]);

  // แท็บที่ซ่อนอยู่ไม่ควรใช้เน็ต
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!active) return;
    const control = new AbortController();
    const element = video.current!;
    const leave = () => control.abort();
    window.addEventListener("pagehide", leave);
    // รอสักครู่ก่อนต่อ เผื่อผู้ใช้กำลังกดเลื่อนผ่านหลายห้อง
    const timer = setTimeout(() => {
      const on = {
        stream: (stream: MediaStream) => {
          element.srcObject = stream;
          // เบราว์เซอร์ยอมให้เล่นเองเฉพาะเมื่อไม่มีเสียง
          element.muted = true;
          void element.play().catch(() => {});
        },
        hasVideo: (has: boolean) => setSoundOnly(!has),
        retry: () => setPlaying(false),
      };
      void keepWatching(room.id, control.signal, on, "peek");
    }, 400);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
      control.abort();
      element.srcObject = null;
      setPlaying(false);
      setSoundOnly(false);
    };
  }, [room.id, active]);

  return (
    <section className="featured" aria-label="ไลฟ์เด่น">
      {cover && <img className="featured-back" src={cover} alt="" loading="lazy" />}
      {cover && !playing && <img className="featured-main" src={cover} alt="" loading="lazy" />}
      {!cover && !playing && <span className="featured-main no-cover" aria-hidden="true">{initial(room.hostName)}</span>}
      {/* ไลฟ์ที่มีแต่เสียงก็ถือว่าเล่นอยู่ แต่วาดเป็นกล่องดำ จึงแสดงวิดีโอเมื่อมีขนาดภาพแล้วเท่านั้น */}
      <video ref={video} className="featured-main" style={{ opacity: playing ? 1 : 0 }} autoPlay playsInline muted onPlaying={(e) => setPlaying(e.currentTarget.videoWidth > 0)} onResize={(e) => setPlaying(e.currentTarget.videoWidth > 0)} aria-label={`ตัวอย่างไลฟ์ของ ${room.hostName}`} />
      <Link className="featured-link" href={`/room/${room.id}`} aria-label={`เข้าดู ${room.title}`}>
        <span className="card-top">
          <span className="live-badge">LIVE</span>
          <span className="count"><Icon name="eye" size={17} />{room.viewers.toLocaleString("th-TH")}</span>
        </span>
        <span className="featured-text">
          <strong>{room.hostName}</strong>
          <span>{room.title}</span>
          {soundOnly && <span role="status">ตอนนี้มีแต่เสียง</span>}
        </span>
      </Link>
      {rooms.length > 1 && (
        <div className="featured-nav">
          <button className="round" disabled={index === 0} onClick={() => setChosen(rooms[index - 1].id)} aria-label="ไลฟ์ก่อนหน้า"><Icon name="up" /></button>
          <button className="round" disabled={index === rooms.length - 1} onClick={() => setChosen(rooms[index + 1].id)} aria-label="ไลฟ์ถัดไป"><Icon name="down" /></button>
        </div>
      )}
    </section>
  );
}
