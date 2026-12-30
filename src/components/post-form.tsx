"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { readCover, sendPost } from "@/lib/cover";
import { MAX_POST_LENGTH } from "@/lib/validate";
import { useSave } from "./admin/use-save";
import { Icon } from "./icons";

export function PostForm() {
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, save } = useSave();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<{ image: Blob; url: string } | null>(null);
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await save(() => sendPost(text, picked?.image))) {
      setText("");
      setPicked(null);
    }
  }

  return (
    <form className="post-form" onSubmit={submit} aria-label="เขียนโพสต์">
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_POST_LENGTH} rows={2} placeholder="วันนี้อยากบอกอะไร" aria-label="ข้อความ" />
      {picked && <div className="post-picked"><img src={picked.url} alt="รูปที่เลือก" /><button type="button" className="round" disabled={busy} onClick={() => setPicked(null)} aria-label="เอารูปออก"><Icon name="close" /></button></div>}
      {error && <p className="error small" role="alert">{error}</p>}
      <div className="row between">
        <button type="button" className="row text-tool" disabled={busy} onClick={() => input.current?.click()}><Icon name="image" />{picked ? "เปลี่ยนรูป" : "เพิ่มรูป"}</button>
        <button className="primary compact" disabled={busy || (!text.trim() && !picked)}>โพสต์</button>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="เลือกไฟล์รูป"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // ให้เลือกไฟล์เดิมซ้ำได้
          e.target.value = "";
          if (file) void save(async () => { const image = await readCover(file); setPicked({ image, url: URL.createObjectURL(image) }); });
        }}
      />
    </form>
  );
}
