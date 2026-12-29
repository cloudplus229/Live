"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { AdminGift } from "@/lib/admin";
import { request, RequestError } from "@/lib/client";
import { EFFECTS, MAX_GIFT_PRICE, MAX_IMAGE_BYTES, type GiftInput } from "@/lib/validate";
import { useSave } from "./use-save";

const NEW: GiftInput = { name: "", price: 1, active: true, effect: "float", image: "", animation: null };

async function upload(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new RequestError(413, "ไฟล์ต้องไม่เกิน 3 MB");
  const response = await fetch("/api/admin/gifts/images", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(response.status, data.error ?? "อัปโหลดไม่สำเร็จ ลองใหม่อีกครั้ง");
  return data.url;
}

/** gift ว่างคือเพิ่มชิ้นใหม่ */
export function GiftForm({ gift }: { gift?: AdminGift }) {
  const router = useRouter();
  const { busy, error, save } = useSave();
  const [draft, setDraft] = useState<GiftInput>(gift ?? NEW);
  const [price, setPrice] = useState(String(gift?.price ?? ""));
  // รหัสเดิมจนกว่าจะบันทึกสำเร็จ กดซ้ำจึงไม่ได้ของขวัญสองชิ้น
  const id = useRef<string | null>(null);
  const set = (change: Partial<GiftInput>) => setDraft((d) => ({ ...d, ...change }));
  const pick = (field: "image" | "animation") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void save(async () => set({ [field]: await upload(file) }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    id.current ??= gift?.id ?? crypto.randomUUID();
    const { name, active, effect, image, animation } = draft;
    const body = { name, price: Number(price), active, effect, image, animation };
    if (await save(() => (gift ? request(`/api/admin/gifts/${gift.id}`, body) : request("/api/admin/gifts", { id: id.current, ...body })))) router.push("/admin/gifts", { scroll: false });
  }

  return (
    <form className="form gift-form" onSubmit={submit}>
      <div className="pickers">
        <label className="picker">
          {draft.image ? <img src={draft.image} alt="" /> : <span className="muted">เลือกภาพ</span>}
          <span>ภาพนิ่ง</span>
          <input type="file" accept="image/png,image/webp" onChange={pick("image")} disabled={busy} />
        </label>
        <label className="picker">
          {draft.animation ? <img src={draft.animation} alt="" /> : <span className="muted">ไม่มี</span>}
          <span>ภาพเคลื่อนไหว</span>
          <input type="file" accept="image/webp,image/gif,image/png" onChange={pick("animation")} disabled={busy} />
        </label>
      </div>
      <p className="small muted">ใช้ภาพจัตุรัสพื้นหลังโปร่งใส PNG หรือ WebP ไม่เกิน 3 MB ภาพนิ่งกว้างราว 192 พิกเซล ภาพเคลื่อนไหวราว 440 พิกเซล ไม่ใส่ก็ได้{draft.animation && <> <button type="button" className="text-button" onClick={() => set({ animation: null })}>เอาภาพเคลื่อนไหวออก</button></>}</p>
      <label className="field"><span>ชื่อ</span><input required maxLength={20} value={draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="field"><span>ราคา (เหรียญ)</span><input type="number" inputMode="numeric" required min={1} max={MAX_GIFT_PRICE} step={1} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
      <div className="chips" role="group" aria-label="เอฟเฟกต์">
        {(Object.keys(EFFECTS) as GiftInput["effect"][]).map((e) => <button key={e} type="button" className="chip" aria-pressed={e === draft.effect} onClick={() => set({ effect: e })}>{EFFECTS[e]}</button>)}
      </div>
      <label className="row check"><input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} />แสดงให้ผู้ชมเลือกส่ง</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy || !draft.image}>{gift ? "บันทึก" : "เพิ่มของขวัญ"}</button>
    </form>
  );
}
