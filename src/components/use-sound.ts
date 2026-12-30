"use client";
import { useCallback, useEffect, useState, type RefObject } from "react";

const KEY = "live-sound";
type Saved = { volume: number; muted: boolean };

function load(): Saved {
  try {
    const { volume, muted } = JSON.parse(localStorage.getItem(KEY) ?? "") as Saved;
    if (volume > 0 && volume <= 1) return { volume, muted: muted === true };
  } catch {
    // ยังไม่เคยตั้ง หรือเบราว์เซอร์ปิดการเก็บข้อมูล
  }
  return { volume: 1, muted: false };
}

function save(value: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // ใช้ได้ในหน้านี้ แต่ครั้งหน้าจะจำไม่ได้
  }
}

/** เสียงของวิดีโอ ค่าที่ผู้ชมตั้งไว้ใช้เฉพาะบนคอม เพราะโทรศัพท์ปรับด้วยปุ่มของเครื่อง */
export function useSound(video: RefObject<HTMLVideoElement | null>, desktop: boolean) {
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  /** เบราว์เซอร์ไม่ให้เปิดเสียงเอง ไม่ใช่ผู้ชมปิด จึงไม่จำค่านี้ */
  const [blocked, setBlocked] = useState(false);

  const apply = useCallback(
    (next: Saved) => {
      if (video.current) {
        video.current.volume = next.volume;
        video.current.muted = next.muted;
      }
      setVolume(next.volume);
      setMuted(next.muted);
    },
    [video],
  );

  useEffect(() => {
    if (desktop) apply(load());
  }, [desktop, apply]);

  const block = useCallback(() => {
    if (video.current) video.current.muted = true;
    setMuted(true);
    setBlocked(true);
  }, [video]);

  /** ผู้ชมปรับเอง เลื่อนจนสุดซ้ายคือปิดเสียง และจำระดับเดิมไว้ใช้ตอนเปิดใหม่ */
  function change(next: Partial<Saved>) {
    const value = { volume: next.volume || volume, muted: next.muted ?? next.volume === 0 };
    apply(value);
    setBlocked(false);
    if (desktop) save(value);
    if (!value.muted) void video.current?.play().catch(() => {});
  }

  return { volume, muted, blocked, block, change };
}

export type Sound = ReturnType<typeof useSound>;
