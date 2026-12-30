"use client";
import { Icon } from "./icons";
import type { Sound } from "./use-sound";

export function VolumeControl({ sound }: { sound: Sound }) {
  const percent = sound.muted ? 0 : Math.round(sound.volume * 100);
  return (
    <div className="volume" role="group" aria-label="เสียง">
      <button onClick={() => sound.change({ muted: !sound.muted })} aria-label={sound.muted ? "เปิดเสียง" : "ปิดเสียง"}><Icon name={sound.muted ? "muted" : "sound"} /></button>
      <input type="range" min={0} max={100} step={5} value={percent} onChange={(e) => sound.change({ volume: Number(e.target.value) / 100 })} aria-label="ระดับเสียง" aria-valuetext={`${percent}%`} />
    </div>
  );
}
