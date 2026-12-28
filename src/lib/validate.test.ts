import { expect, test } from "vitest";
import { ageOn, parseGift, parseRegistration, parseRoom } from "./validate";

const today = new Date("2026-12-28T00:00:00Z");
const valid = { username: "mali_01", displayName: " มะลิ ", password: "password1", birthDate: "2000-02-29" };

test("รับข้อมูลสมัครที่ถูกต้องและตัดช่องว่าง", () => {
  expect(parseRegistration(valid, today).displayName).toBe("มะลิ");
});

test.each([{ username: "มะลิ" }, { username: "ab" }, { displayName: "  " }, { password: "short" }, { birthDate: "2001-02-29" }, { birthDate: "2027-01-01" }, { birthDate: "" }])(
  "ไม่รับ %o",
  (change) => expect(() => parseRegistration({ ...valid, ...change }, today)).toThrow(),
);

test("นับอายุครบปีในวันเกิดพอดี", () => {
  expect(ageOn("2008-12-28", today)).toBe(18);
  expect(ageOn("2008-12-29", today)).toBe(17);
});

test("ห้องต้องมีชื่อและหมวดที่รู้จัก", () => {
  expect(parseRoom({ title: " เพลง ", category: "ดนตรี" })).toEqual({ title: "เพลง", category: "ดนตรี" });
  expect(() => parseRoom({ title: "", category: "ดนตรี" })).toThrow();
  expect(() => parseRoom({ title: "เพลง", category: "x" })).toThrow();
});

const gift = { giftId: "rose", quantity: 5, key: "3f2b8c1e-0d4a-4f6b-9a57-1c2d3e4f5a6b" };

test("รับคำสั่งส่งของขวัญที่ถูกต้อง", () => expect(parseGift(gift)).toEqual(gift));

test.each([{ quantity: 0 }, { quantity: -5 }, { quantity: 1.5 }, { quantity: 100 }, { quantity: "5" }, { giftId: "" }, { giftId: 1 }, { key: "x" }, { key: undefined }])(
  "ไม่รับของขวัญ %o",
  (change) => expect(() => parseGift({ ...gift, ...change })).toThrow(),
);
