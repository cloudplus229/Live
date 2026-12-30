"use client";
import { request } from "@/lib/client";
import { useSave } from "./use-save";

/** สวิตช์ที่บันทึกทันทีเมื่อกด */
export function Switch({ label, hint, on, path, field, disabled = false }: { label: string; hint: string; on: boolean; path: string; field: string; disabled?: boolean }) {
  const { busy, error, save } = useSave();
  return (
    <div className="setting">
      <div className="grow">
        <strong>{label}</strong>
        <p className="small muted">{hint}</p>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <button className="switch" role="switch" aria-checked={on} aria-label={label} disabled={busy || disabled} onClick={() => save(() => request(path, { [field]: !on }))} />
    </div>
  );
}
