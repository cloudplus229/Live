"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** แสดงพร้อมกันไม่เกิน atOnce ชิ้น ที่เหลือรอคิว ถ้าคิวเต็มจะทิ้งชิ้นที่มาทีหลัง */
export function useQueue<T extends { id: string }>(atOnce: number, showMs: number | ((item: T) => number), maxWaiting: number): [T[], (item: T) => void] {
  const [shown, setShown] = useState<T[]>([]);
  const waiting = useRef<T[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const push = useCallback(
    (item: T) => {
      const next = () => {
        while (timers.current.size < atOnce && waiting.current.length > 0) {
          const current = waiting.current.shift()!;
          setShown((now) => [...now, current]);
          const timer = setTimeout(() => {
            timers.current.delete(timer);
            setShown((now) => now.filter((i) => i.id !== current.id));
            next();
          }, typeof showMs === "number" ? showMs : showMs(current));
          timers.current.add(timer);
        }
      };
      if (waiting.current.length < maxWaiting) waiting.current.push(item);
      next();
    },
    [atOnce, showMs, maxWaiting],
  );

  useEffect(() => {
    const running = timers.current;
    return () => {
      running.forEach(clearTimeout);
      running.clear();
      waiting.current = [];
    };
  }, []);

  return [shown, push];
}
