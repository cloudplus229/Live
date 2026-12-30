import { expect, test } from "vitest";
import { ticks } from "./chart";

test("เส้นแบ่งแกนเป็นเลขกลมและครอบคลุมค่ามากที่สุด", () => {
  expect(ticks(0)).toEqual([0, 1]);
  expect(ticks(3)).toEqual([0, 1, 2, 3]);
  expect(ticks(7)).toEqual([0, 2, 4, 6, 8]);
  expect(ticks(12_300)).toEqual([0, 5000, 10_000, 15_000]);
  for (const max of [1, 9, 41, 999, 1001, 7_654_321]) expect(ticks(max).at(-1)).toBeGreaterThanOrEqual(max);
});
