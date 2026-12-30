"use client";
import { Children, useEffect, useRef, useState } from "react";

const EVERY_MS = 5000;

/** เลื่อนเองทุก 5 วินาที หยุดเมื่อผู้ใช้แตะหรือโฟกัส และไม่เลื่อนเองถ้าตั้งค่าลดการเคลื่อนไหว */
export function Carousel({ label, children }: { label: string; children: React.ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const slides = Children.toArray(children);
  const count = slides.length;

  useEffect(() => {
    if (touched || count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      const element = list.current;
      // กว้างศูนย์คือถูกซ่อนบนจอคอม
      if (!element?.clientWidth || document.visibilityState !== "visible") return;
      const next = (Math.round(element.scrollLeft / element.clientWidth) + 1) % count;
      element.scrollTo({ left: next * element.clientWidth, behavior: "smooth" });
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [touched, count]);

  return (
    <section className="carousel" aria-label={label} onPointerDown={() => setTouched(true)} onFocus={() => setTouched(true)}>
      <ul ref={list} onScroll={(e) => e.currentTarget.clientWidth && setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {slides.map((slide, i) => <li key={i}>{slide}</li>)}
      </ul>
      {count > 1 && <span className="carousel-count" aria-hidden="true">{Math.min(index + 1, count)}/{count}</span>}
    </section>
  );
}
