"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Room } from "@/lib/rooms";
import { keepWatching } from "@/lib/webrtc";
import { Icon } from "./icons";
import { coverUrl } from "./room-card";

/** ต้องตรงกับจุดเปลี่ยนเป็นหน้าจอคอมใน globals.css */
const DESKTOP = "(min-width: 900px)";

/** ไลฟ์เด่นบนจอคอม เล่นภาพจริงแบบไม่มีเสียง บนโทรศัพท์จะไม่ต่อวิดีโอเลย */
export function Featured({ rooms }: { rooms: Room[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [chosen, setChosen] = useState(rooms[0].id);
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  // ห้องที่เลือกอาจจบไปแล้วหลังรายการอัปเดต
  const index = Math.max(0, rooms.findIndex((r) => r.id === chosen));
  const room = rooms[index];
  const cover = coverUrl(room);

  // จำห้องที่กำลังแสดงไว้ เพื่อไม่ให้สลับเองเมื่ออันดับเปลี่ยน
  useEffect(() => setChosen(room.id), [room.id]);

  // แท็บที่ซ่อนอยู่ไม่ควรใช้เน็ตและไม่ควรนับเป็นผู้ชม
  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP);
    const update = () => setActive(desktop.matches && document.visibilityState === "visible");
    update();
    desktop.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      desktop.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const control = new AbortController();
    const element = video.current!;
    const leave = () => control.abort();
    window.addEventListener("pagehide", leave);
    // รอสักครู่ก่อนต่อ เผื่อผู้ใช้กำลังกดเลื่อนผ่านหลายห้อง
    const timer = setTimeout(() => {
      void keepWatching(room.id, control.signal, {
        stream: (stream) => {
          element.srcObject = stream;
          void element.play().catch(() => {});
        },
        retry: () => setPlaying(false),
      });
    }, 400);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
      control.abort();
      element.srcObject = null;
      setPlaying(false);
    };
  }, [room.id, active]);

  return (
    <section className="featured" aria-label="ไลฟ์เด่น">
      {cover && <img className="featured-back" src={cover} alt="" loading="lazy" />}
      {cover && !playing && <img className="featured-main" src={cover} alt="" loading="lazy" />}
      <video ref={video} className="featured-main" autoPlay playsInline muted onPlaying={() => setPlaying(true)} aria-label={`ตัวอย่างไลฟ์ของ ${room.hostName}`} />
      <Link className="featured-link" href={`/room/${room.id}`} aria-label={`เข้าดู ${room.title}`}>
        <span className="card-top">
          <span className="live-badge">LIVE</span>
          <span className="count"><Icon name="eye" size={17} />{room.viewers.toLocaleString("th-TH")}</span>
        </span>
        <span className="featured-text">
          <strong>{room.hostName}</strong>
          <span>{room.title}</span>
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
