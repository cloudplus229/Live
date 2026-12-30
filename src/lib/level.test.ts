import { expect, test } from "vitest";
import { coinsFor, levelFor } from "./level";

test.each([[0, 1], [99, 1], [100, 2], [399, 2], [400, 3], [10_000, 11]])("ส่ง %i เหรียญได้ Level %i", (coins, level) => expect(levelFor(coins)).toBe(level));

test("เกณฑ์ของแต่ละระดับตรงกับการคิดระดับ", () => {
  for (let level = 2; level < 200; level++) {
    expect(levelFor(coinsFor(level))).toBe(level);
    expect(levelFor(coinsFor(level) - 1)).toBe(level - 1);
  }
});
