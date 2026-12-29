"use client";
import { useEffect, useRef } from "react";
import type { RoomEvent } from "@/lib/events";

const RETRY_MS = 3000;

/** ฟังเหตุการณ์สดในห้อง onOpen ถูกเรียกทุกครั้งที่ต่อสำเร็จ รวมถึงตอนต่อใหม่หลังสายหลุด */
export function useRoomEvents(roomId: string, onEvent: (event: RoomEvent) => void, onOpen: () => void): void {
  const handlers = useRef({ onEvent, onOpen });
  useEffect(() => {
    handlers.current = { onEvent, onOpen };
  });

  useEffect(() => {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      source = new EventSource(`/api/rooms/${roomId}/events`);
      source.onopen = () => handlers.current.onOpen();
      source.onmessage = (e) => handlers.current.onEvent(JSON.parse(e.data) as RoomEvent);
      // เบราว์เซอร์ต่อใหม่ให้เองเมื่อสายหลุด แต่เลิกถ้าเซิร์ฟเวอร์ตอบผิดพลาด เช่นตอนกำลังอัปเดตเว็บ
      source.onerror = () => {
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, RETRY_MS);
      };
    };
    connect();
    return () => {
      source.close();
      clearTimeout(retry);
    };
  }, [roomId]);
}
