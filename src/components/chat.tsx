"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/chat";
import { message as errorText, request } from "@/lib/client";
import { MAX_CHAT_LENGTH } from "@/lib/validate";
import { Icon } from "./icons";

const NEAR_END_PX = 40;

export function ChatLog({ messages }: { messages: ChatMessage[] }) {
  const box = useRef<HTMLDivElement>(null);
  // เลื่อนตามข้อความใหม่ ยกเว้นตอนที่ผู้ใช้เลื่อนขึ้นไปอ่านข้อความเก่าอยู่
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages]);

  return (
    <div
      ref={box}
      className="chat-log"
      role="log"
      aria-label="แชต"
      tabIndex={0}
      onScroll={({ currentTarget: el }) => (following.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END_PX)}
    >
      {messages.map((m) => (
        <p key={m.id}>
          {m.host && <span className="host-tag">ผู้ไลฟ์</span>}
          <strong>{m.name}</strong> {m.text}
        </p>
      ))}
    </div>
  );
}

export function ChatForm({ roomId, onSent }: { roomId: string; onSent: (message: ChatMessage) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    const sending = text;
    if (busy || !sending.trim()) return;
    setBusy(true);
    setError("");
    try {
      onSent((await request<{ message: ChatMessage }>(`/api/rooms/${roomId}/chat`, { text: sending })).message);
      // ระหว่างรอ ผู้ใช้อาจพิมพ์ข้อความถัดไปแล้ว
      setText((now) => (now === sending ? "" : now));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <input aria-label="ข้อความแชต" placeholder="พิมพ์ข้อความ" value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_CHAT_LENGTH} autoComplete="off" enterKeyHint="send" />
      <button aria-label="ส่งข้อความ" disabled={busy || !text.trim()}><Icon name="send" /></button>
    </form>
  );
}

export const ChatLogin = ({ roomId }: { roomId: string }) => <Link className="chat-login" href={`/login?next=/room/${roomId}`}>เข้าสู่ระบบเพื่อแชต</Link>;
