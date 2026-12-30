import { expect, test } from "vitest";
import { levelFor } from "./level";

test.each([[0, 1], [99, 1], [100, 2], [399, 2], [400, 3], [10_000, 11]])("ส่ง %i เหรียญได้ Level %i", (coins, level) => expect(levelFor(coins)).toBe(level));
