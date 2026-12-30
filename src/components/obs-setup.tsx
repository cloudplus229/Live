"use client";
import { useEffect, useRef, useState } from "react";
import { message, request } from "@/lib/client";

function CopyField({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // เบราว์เซอร์ไม่ให้คัดลอกเอง จึงเลือกข้อความไว้ให้
      setShown(true);
      input.current?.select();
    }
  }
  return (
    <div className="field">
      <span>{label}</span>
      <div className="copy-field">
        <input ref={input} type={shown ? "text" : "password"} value={value} readOnly autoComplete="off" aria-label={label} onFocus={(e) => shown && e.currentTarget.select()} />
        {secret && <button type="button" onClick={() => setShown(!shown)} aria-label={`${shown ? "ซ่อน" : "แสดง"} ${label}`}>{shown ? "ซ่อน" : "แสดง"}</button>}
        <button type="button" onClick={copy} disabled={!value} aria-label={`คัดลอก ${label}`}>{copied ? "คัดลอกแล้ว" : "คัดลอก"}</button>
      </div>
    </div>
  );
}

/** ค่าที่ผู้ไลฟ์ต้องใส่ใน OBS ใส่ครั้งเดียวใช้ได้ทุกไลฟ์ ชื่อเมนูตรงกับ OBS ภาษาอังกฤษ */
export function ObsSetup() {
  const [server, setServer] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    setServer(`${window.location.origin}/obs`);
    request<{ key: string }>("/api/stream-key").then((r) => setKey(r.key), (e) => setError(message(e)));
  }, []);

  async function reset() {
    setAsking(false);
    setError("");
    try {
      setKey((await request<{ key: string }>("/api/stream-key", {})).key);
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    <section className="form" aria-label="ตั้งค่า OBS">
      <h3>ตั้งค่า OBS ครั้งแรกครั้งเดียว</h3>
      <ol className="steps">
        <li>ใช้ OBS รุ่น 30 ขึ้นไป เปิด Settings แล้วเลือก Stream</li>
        <li>เลือก Service เป็น <b>WHIP</b> แล้ววางสองค่านี้</li>
      </ol>
      <CopyField label="Server" value={server} />
      <CopyField label="Bearer Token" value={key} secret />
      {asking ? (
        <div className="form">
          <p className="small">คีย์เดิมจะใช้ไม่ได้ ต้องวางคีย์ใหม่ใน OBS</p>
          <div className="row">
            <button type="button" className="secondary grow" onClick={() => setAsking(false)}>ใช้คีย์เดิม</button>
            <button type="button" className="secondary grow" onClick={reset}>เปลี่ยนคีย์</button>
          </div>
        </div>
      ) : (
        <p className="small muted">ใครมีคีย์นี้ก็ไลฟ์ในชื่อคุณได้ <button type="button" className="text-button small" onClick={() => setAsking(true)}>เปลี่ยนคีย์</button></p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <ol className="steps" start={3}>
        <li>ที่ Output เลือก Output Mode เป็น Advanced แล้วตั้ง Video Encoder เป็น <b>H.264</b> (เช่น x264 หรือ NVENC H.264) Bitrate ไม่เกิน <b>2500 Kbps</b> และ Keyframe Interval เป็น <b>1 s</b></li>
        <li>ที่ Video ตั้ง Output Resolution เป็น <b>1280x720</b> ไลฟ์แนวตั้งใช้ 720x1280</li>
      </ol>
    </section>
  );
}
