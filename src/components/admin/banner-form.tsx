"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { readBanner, sendBanner } from "@/lib/cover";
import { useSave } from "./use-save";

export function BannerForm() {
  const form = useRef<HTMLFormElement>(null);
  const { busy, error, save } = useSave();
  const [picked, setPicked] = useState<{ image: Blob; url: string } | null>(null);
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!picked) return;
    if (await save(() => sendBanner(picked.image, String(data.get("title")), String(data.get("link"))))) {
      form.current?.reset();
      setPicked(null);
    }
  }

  return (
    <form ref={form} className="form gift-form" onSubmit={submit}>
      <label className="picker banner-picker">
        {picked ? <img src={picked.url} alt="ภาพที่เลือก" /> : <span className="muted">เลือกภาพ</span>}
        <input
          type="file"
          accept="image/*"
          aria-label="เลือกภาพแบนเนอร์"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void save(async () => { const image = await readBanner(file); setPicked({ image, url: URL.createObjectURL(image) }); });
          }}
        />
      </label>
      <p className="small muted">ใช้ภาพแนวนอน 1280 × 480 พิกเซล ภาพสัดส่วนอื่นจะถูกตัดขอบให้พอดี</p>
      <label className="field"><span>ข้อความบนภาพ สำหรับคนที่มองไม่เห็นภาพ</span><input name="title" required maxLength={80} /></label>
      <label className="field"><span>ลิงก์เมื่อกด ไม่ใส่ก็ได้ เช่น /ranking หรือ https://…</span><input name="link" maxLength={500} autoCapitalize="none" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy || !picked}>เพิ่มแบนเนอร์</button>
    </form>
  );
}
