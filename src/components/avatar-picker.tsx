"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { message, request } from "@/lib/client";
import { readAvatar, sendAvatar } from "@/lib/cover";
import { Icon } from "./icons";
import { Avatar } from "./room-card";

/** กดรูปเพื่อเลือกรูปใหม่ removable แสดงปุ่มลบด้วย */
export function AvatarPicker({ name, avatar, removable }: { name: string; avatar: string | null; removable?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      router.refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="avatar-picker" role="group" aria-label="รูปโปรไฟล์">
      <button type="button" className="avatar-button" disabled={busy} onClick={() => input.current?.click()} aria-label={avatar ? "เปลี่ยนรูปโปรไฟล์" : "เพิ่มรูปโปรไฟล์"}>
        <Avatar name={name} src={avatar} />
        <span className="avatar-edit"><Icon name="edit" size={16} /></span>
      </button>
      {removable && avatar && <button type="button" className="text-button" disabled={busy} onClick={() => void save(() => request("/api/me/avatar", undefined, "DELETE"))}>ลบรูป</button>}
      {error && <p className="small error" role="alert">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="เลือกไฟล์รูปโปรไฟล์"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void save(async () => sendAvatar(await readAvatar(file)));
          // ให้เลือกไฟล์เดิมซ้ำได้
          e.target.value = "";
        }}
      />
    </div>
  );
}
