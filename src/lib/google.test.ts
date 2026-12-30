import { expect, test } from "vitest";
import { googleError, openSignup, readIdToken, sealSignup, SIGNUP_SECONDS } from "./google";
import { verifyMediaToken } from "./token";
import { safeNext } from "./validate";

const now = 1_800_000_000_000;
const claims = { iss: "https://accounts.google.com", aud: "client", exp: now / 1000 + 60, nonce: "n", sub: "123", name: "มะลิ" };
const read = (change: object) => readIdToken(`e30.${Buffer.from(JSON.stringify({ ...claims, ...change })).toString("base64url")}.x`, "client", "n", now);

test("อ่านตัวตนจากโทเคนของ Google", () => expect(read({})).toEqual({ sub: "123", name: "มะลิ", email: null }));

test("ใช้อีเมลจาก Google เฉพาะที่ยืนยันแล้ว", () => {
  expect(read({ email: "Mali@Example.com", email_verified: true }).email).toBe("mali@example.com");
  for (const change of [{ email_verified: false }, {}, { email_verified: "true" }, { email: "x", email_verified: true }]) expect(read({ email: "mali@example.com", ...change }).email).toBeNull();
});

test.each([{ iss: "https://evil.example" }, { aud: "other" }, { aud: ["client"] }, { exp: now / 1000 }, { exp: undefined }, { nonce: "x" }, { nonce: undefined }, { sub: "" }, { sub: undefined }])("ไม่รับโทเคนที่ %o", (change) =>
  expect(() => read(change)).toThrow(),
);

test("ไม่รับโทเคนที่อ่านไม่ออก", () => {
  for (const token of ["", "x", "a.b.c"]) expect(() => readIdToken(token, "client", "n", now)).toThrow("failed");
});

const secret = "s".repeat(32);
const signup = { sub: "123", name: "มะลิ", email: "mali@example.com", next: "/me" };

test("ข้อมูลสมัครที่ค้างไว้แก้ไม่ได้ หมดอายุ และใช้แทนโทเคนวิดีโอไม่ได้", () => {
  const sealed = sealSignup(signup, secret, now);
  expect(openSignup(sealed, secret, now)).toEqual(signup);
  expect(openSignup(sealed, secret, now + SIGNUP_SECONDS * 1000)).toBeNull();
  expect(openSignup(sealed, "x".repeat(32), now)).toBeNull();
  const forged = Buffer.from(JSON.stringify({ ...signup, sub: "456", exp: now + 1000 })).toString("base64url");
  expect(openSignup(`${forged}.${sealed.split(".")[1]}`, secret, now)).toBeNull();
  expect(verifyMediaToken(sealed, "room", "publish", secret, now)).toBe(false);
});

test("ไม่แสดงข้อความหรือพาไปที่อยู่ที่มาจากลิงก์", () => {
  expect(googleError("banned")).not.toBe("");
  for (const code of [undefined, "โอนเงินมาที่", "constructor", ["banned"]]) expect(googleError(code)).toBe("");
  expect(safeNext("/me")).toBe("/me");
  for (const next of [undefined, "//evil.example", "https://evil.example", "/me/../x"]) expect(safeNext(next)).toBe("/");
});
