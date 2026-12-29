"use client";
import { useEffect, useState } from "react";

/** ต้องตรงกับจุดเปลี่ยนเป็นหน้าจอคอมใน globals.css และ watch.css */
const DESKTOP = "(min-width: 900px)";

/** เป็น false ตอนวาดครั้งแรกเสมอ โทรศัพท์จึงไม่โหลดข้อมูลของส่วนที่มีเฉพาะบนคอม */
export function useDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(DESKTOP);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}
