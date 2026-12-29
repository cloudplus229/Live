"use client";
import Link from "next/link";
import { useState } from "react";
import { request } from "@/lib/client";

export function FollowButton({ hostId, initial, loginNext }: { hostId: string; initial: boolean; loginNext?: string }) {
  const [following, setFollowing] = useState(initial);
  const [busy, setBusy] = useState(false);
  if (loginNext) return <Link className="pill follow" href={`/login?next=${loginNext}`}>ติดตาม</Link>;

  async function toggle() {
    setBusy(true);
    try {
      setFollowing((await request<{ following: boolean }>(`/api/hosts/${hostId}/follow`, { following: !following })).following);
    } catch {
      // ปุ่มคงสถานะเดิม กดใหม่ได้
    } finally {
      setBusy(false);
    }
  }
  return <button className="pill follow" aria-pressed={following} disabled={busy} onClick={toggle}>{following ? "ติดตามแล้ว" : "ติดตาม"}</button>;
}
