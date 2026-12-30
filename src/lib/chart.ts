/** เส้นแบ่งแกนตั้งเป็นเลขกลม ๆ เริ่มจากศูนย์ และเส้นบนสุดไม่ต่ำกว่าค่ามากที่สุด */
export function ticks(max: number): number[] {
  const rough = Math.max(max, 1) / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, ([1, 2, 5, 10].find((n) => n * unit >= rough) ?? 10) * unit);
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}
