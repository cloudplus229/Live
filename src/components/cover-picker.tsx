"use client";
import { useRef, useState } from "react";
import { message } from "@/lib/client";
import { readCover } from "@/lib/cover";

/** image มีเมื่อเพิ่งเลือกรูปใหม่ ถ้าไม่มีคือรูปที่ส่งไว้แล้ว */
export type Cover = { url: string; image?: Blob } | null;

export function CoverPicker({ cover, disabled, onChange }: { cover: Cover; disabled: boolean; onChange: (cover: Cover) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const image = await readCover(file);
      onChange({ url: URL.createObjectURL(image), image });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cover-picker" role="group" aria-label="รูปหน้าปก">
      <button type="button" className="cover-preview" disabled={disabled || busy} onClick={() => input.current?.click()} aria-label={cover ? "เปลี่ยนรูปหน้าปก" : "เพิ่มรูปหน้าปก"}>
        {cover ? <img src={cover.url} alt="รูปหน้าปกที่เลือก" /> : <span aria-hidden="true">+</span>}
      </button>
      <div className="grow">
        <strong>รูปหน้าปก</strong>
        {error ? <p className="small error" role="alert">{error}</p> : <p className="small muted">{busy ? "กำลังเตรียมรูป" : cover ? "แสดงบนหน้าแรกระหว่างไลฟ์" : "ถ้าไม่เพิ่ม จะใช้ภาพจากกล้อง"}</p>}
      </div>
      {cover && <button type="button" className="text-button small" disabled={disabled || busy} onClick={() => onChange(null)}>ลบรูป</button>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="เลือกไฟล์รูปหน้าปก"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          // ให้เลือกไฟล์เดิมซ้ำได้
          e.target.value = "";
        }}
      />
    </div>
  );
}
