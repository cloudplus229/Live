"use client";
import { useState } from "react";
import { ticks } from "@/lib/chart";
import { compact, number } from "@/lib/format";

type Point = { day: string; label: string; value: number };

/** กราฟแท่งรายวัน ชี้ แตะ หรือกดลูกศรเพื่อดูค่าของแต่ละวัน */
export function DayChart({ title, unit, points }: { title: string; unit: string; points: Point[] }) {
  const [at, setAt] = useState<number | null>(null);
  const marks = ticks(Math.max(...points.map((p) => p.value)));
  const top = marks.at(-1)!;
  const active = at === null ? undefined : points[at];
  const middle = at === null ? 0 : ((at + 0.5) / points.length) * 100;
  // ป้ายวันที่ราวสี่จุด นับถอยจากวันนี้
  const every = Math.ceil(points.length / 4);
  const labelled = points.map((p, i) => ({ ...p, i })).filter(({ i }) => (points.length - 1 - i) % every === 0);

  function point(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(points.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * points.length))));
  }
  function key(e: React.KeyboardEvent) {
    const last = points.length - 1;
    const next = { ArrowLeft: Math.max(0, (at ?? last) - 1), ArrowRight: Math.min(last, (at ?? last) + 1), Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setAt(next);
  }

  return (
    <figure className="chart">
      <div className="plot">
        {marks.map((m) => <span key={m} className="mark" style={{ bottom: `${(m / top) * 100}%` }}><span>{compact(m)}</span></span>)}
        <div
          className={points.length > 45 ? "bars dense" : "bars"}
          tabIndex={0}
          role="slider"
          aria-label={`${title} รายวัน`}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={at ?? points.length - 1}
          aria-valuetext={(({ label, value }) => `${label} ${number(value)} ${unit}`)(active ?? points.at(-1)!)}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setAt(null)}
          onFocus={(e) => e.currentTarget.matches(":focus-visible") && setAt(points.length - 1)}
          onBlur={() => setAt(null)}
          onKeyDown={key}
        >
          {points.map((p, i) => <span key={p.day} className={i === at ? "bar at" : "bar"}><i style={{ height: `${(p.value / top) * 100}%` }} /></span>)}
        </div>
        {active && (
          <div className="tip" aria-hidden="true" style={{ left: `${middle}%`, transform: `translateX(-${middle}%)` }}>
            <strong>{number(active.value)} {unit}</strong>
            <span>{active.label}</span>
          </div>
        )}
      </div>
      <div className="days" aria-hidden="true">
        {labelled.map((p) => <span key={p.day} style={{ left: `${((p.i + 0.5) / points.length) * 100}%` }}>{p.label}</span>)}
      </div>
      <details>
        <summary>ดูเป็นตาราง</summary>
        <div className="table">
          <table>
            <thead><tr><th scope="col">วันที่</th><th scope="col">{title} ({unit})</th></tr></thead>
            <tbody>{points.toReversed().map((p) => <tr key={p.day}><td>{p.label}</td><td>{number(p.value)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
