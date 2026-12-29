"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

export function ShareButton() {
  const [result, setResult] = useState("");
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(""), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setResult("คัดลอกลิงก์แล้ว");
    } catch {
      setResult("คัดลอกไม่ได้ ให้คัดลอกจากแถบที่อยู่");
    }
  }
  return (
    <>
      <button className="round share" onClick={copy} aria-label="คัดลอกลิงก์ห้องนี้"><Icon name="share" /></button>
      <span className={result ? "pill share-result" : "hidden"} role="status">{result}</span>
    </>
  );
}
