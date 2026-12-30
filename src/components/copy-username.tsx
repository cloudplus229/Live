"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icons";

/** แสดงชื่อผู้ใช้แบบมี @ แต่คัดลอกแบบไม่มี เพื่อให้วางในช่องเข้าสู่ระบบหรือช่องค้นหาได้เลย */
export function CopyUsername({ username }: { username: string }) {
  const [result, setResult] = useState<"done" | "failed" | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <div className="copy-username">
      <span className="muted">@{username}</span>
      <button type="button" className="small" onClick={() => void (async () => navigator.clipboard.writeText(username))().then(() => setResult("done"), () => setResult("failed"))} aria-label="คัดลอกชื่อผู้ใช้">
        <Icon name={result === "done" ? "check" : "copy"} size={16} />
        {result === "done" ? "คัดลอกแล้ว" : result === "failed" ? "คัดลอกไม่ได้" : "คัดลอก"}
      </button>
      <span className="hidden" role="status">{result === "done" ? "คัดลอกชื่อผู้ใช้แล้ว" : result === "failed" ? "คัดลอกไม่ได้ ให้กดค้างที่ชื่อผู้ใช้แทน" : ""}</span>
    </div>
  );
}
