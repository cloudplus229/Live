import { expect, test } from "vitest";
import { ageOn, InputError, parseBanner, parseChat, parseCoins, parseContact, parseGift, parseGiftInput, parseMail, parsePost, parseRegistration, parseRoom } from "./validate";

const today = new Date("2026-12-28T00:00:00Z");
const valid = { username: "mali_01", displayName: " มะลิ ", password: "password1", birthDate: "2000-02-29" };

test("รับข้อมูลสมัครที่ถูกต้องและตัดช่องว่าง", () => {
  expect(parseRegistration(valid, today).displayName).toBe("มะลิ");
});

test("อีเมลและเบอร์โทร เก็บรูปแบบเดียว และเว้นได้เมื่อแอปรุ่นเก่าไม่ได้ส่งมา", () => {
  expect(parseContact({})).toEqual({ email: null, phone: null });
  expect(parseContact({ email: " Mali.S+live@Example.co.th ", phone: "081-234 5678" })).toEqual({ email: "mali.s+live@example.co.th", phone: "+66812345678" });
  for (const [phone, saved] of [["+66 81 234 5678", "+66812345678"], ["+66 (0)81 234 5678", "+66812345678"], ["02-123-4567", "+6621234567"], ["+1 415 555 0100", "+14155550100"]]) expect(parseContact({ phone }).phone).toBe(saved);
  for (const phone of ["", "812345678", "08123", "08123456789", "+66", "0812x45678", null]) expect(() => parseContact({ phone }), String(phone)).toThrow(InputError);
  for (const email of ["", "mali", "a@b", "a b@example.com", "a@example.com,b@example.com", "a@example.com\nBcc: b@example.com", "มะลิ@example.com", "<a@example.com>", null]) expect(() => parseContact({ email }), String(email)).toThrow(InputError);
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

test("แชตตัดช่องว่าง อักขระควบคุม และตัวกลับทิศ แต่เก็บอีโมจิไว้ครบ", () => {
  expect(parseChat({ text: "  สวัสดี\u0000\n\u202eครับ 👨‍👩‍👧 " })).toBe("สวัสดี ครับ 👨‍👩‍👧");
  expect(parseChat({ text: "ก".repeat(200) })).toHaveLength(200);
});

test.each([{ text: "" }, { text: " \n " }, { text: "\u200b\u200d" }, { text: "ก".repeat(201) }, { text: 5 }, {}])("ไม่รับแชต %o", (input) => expect(() => parseChat(input)).toThrow());

test("ราคาและข้อมูลของขวัญจากหลังบ้าน", () => {
  const gift = { name: " ดาว ", price: 5, active: true, effect: "float", image: "/a.png", animation: "" };
  expect(parseGiftInput(gift)).toEqual({ ...gift, name: "ดาว", animation: null });
  for (const bad of [{ price: 0 }, { price: 1.5 }, { price: "5" }, { price: 1_000_001 }, { name: "" }, { effect: "toString" }, { image: "" }]) expect(() => parseGiftInput({ ...gift, ...bad })).toThrow(InputError);
});

test("ค่า SMTP จากหลังบ้าน", () => {
  const mail = { host: "SMTP.gmail.com", port: 587, username: "a@gmail.com", password: "abcd efgh ijkl mnop", fromName: "Live", fromAddress: "a@gmail.com" };
  expect(parseMail(mail)).toEqual({ ...mail, host: "smtp.gmail.com", password: "abcdefghijklmnop" });
  expect(parseMail({ ...mail, host: "smtp.example.com" }).password).toBe(mail.password);
  expect(parseMail({ ...mail, password: "" }).password).toBeNull();
  for (const bad of [{ host: "" }, { host: "http://x" }, { host: "a b" }, { port: "587" }, { port: 0 }, { port: 70000 }, { fromName: " " }, { fromName: "a\r\nBcc: x" }, { fromAddress: "x" }, { username: "a\nb" }]) expect(() => parseMail({ ...mail, ...bad }), JSON.stringify(bad)).toThrow(InputError);
});

test("จำนวนเหรียญที่แอดมินเติมหรือหัก", () => {
  const order = { amount: -5, note: "คืน", key: "00000000-0000-4000-8000-000000000000" };
  expect(parseCoins(order)).toEqual(order);
  for (const bad of [{ amount: 0 }, { amount: 0.5 }, { amount: 10_000_001 }, { amount: NaN }, { note: " " }, { key: "x" }]) expect(() => parseCoins({ ...order, ...bad })).toThrow(InputError);
});

test("ลิงก์ของแบนเนอร์เป็นหน้าในเว็บหรือ https เท่านั้น", () => {
  expect(parseBanner({ title: " ปีใหม่ ", link: "" })).toEqual({ title: "ปีใหม่", link: null });
  for (const link of ["/", "/ranking?board=hosts", "https://example.com/a?b=1"]) expect(parseBanner({ title: "ก", link }).link).toBe(link);
  for (const link of ["javascript:alert(1)", "//evil.example", "/\\evil.example", "http://example.com", "ranking", "https://", "/a b"]) expect(() => parseBanner({ title: "ก", link }), link).toThrow(InputError);
  expect(() => parseBanner({ title: " ", link: "" })).toThrow(InputError);
});

test("โพสต์เก็บการขึ้นบรรทัดใหม่ และต้องมีข้อความหรือรูป", () => {
  expect(parsePost(" สวัสดี\r\nวันนี้\n\n\n \nฝนตก\u0000\u202e ", false)).toBe("สวัสดี\nวันนี้\n\nฝนตก");
  expect(parsePost(" \u200b ", true)).toBe("");
  expect(parsePost(null, true)).toBe("");
  for (const bad of ["", " \n ", "\u200b", null, "ก".repeat(501)]) expect(() => parsePost(bad, false)).toThrow(InputError);
});
