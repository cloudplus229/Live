import { expect, test } from "vitest";
import { createMediaToken, createStreamKey, streamKeyOwner, verifyMediaToken } from "./token";

const secret = "s".repeat(32);
const room = "0b9c1f0e-6f3e-4c8e-9a39-0f6f4a1c2d3e";
const now = 1_800_000_000_000;

test("โทเคนใช้ได้เฉพาะห้อง สิทธิ์ และเวลาที่กำหนด", () => {
  const token = createMediaToken(room, "read", secret, now);
  expect(verifyMediaToken(token, room, "read", secret, now + 59_000)).toBe(true);
  expect(verifyMediaToken(token, room, "read", secret, now + 61_000)).toBe(false);
  expect(verifyMediaToken(token, room, "publish", secret, now)).toBe(false);
  expect(verifyMediaToken(token, room.replace("0b", "1b"), "read", secret, now)).toBe(false);
  expect(verifyMediaToken(token, room, "read", "x".repeat(32), now)).toBe(false);
});

test("โทเคนที่ถูกแก้หรือผิดรูปใช้ไม่ได้", () => {
  const [, signature] = createMediaToken(room, "read", secret, now).split(".");
  const forged = Buffer.from(JSON.stringify({ roomId: room, action: "publish", exp: 9e9 })).toString("base64url");
  for (const bad of [`${forged}.${signature}`, "", ".", "a.b", "a.b.c"]) expect(verifyMediaToken(bad, room, "publish", secret, now)).toBe(false);
});

test("สตรีมคีย์บอกเจ้าของได้ และเปลี่ยนเมื่อขอใหม่", () => {
  const key = createStreamKey(room, 1, secret);
  expect(streamKeyOwner(key)).toBe(room);
  expect(createStreamKey(room, 1, secret)).toBe(key);
  expect(createStreamKey(room, 2, secret)).not.toBe(key);
  expect(createStreamKey(room, 1, "x".repeat(32))).not.toBe(key);
  for (const bad of ["", "live_", `live_${room}_x`, key.slice(1)]) expect(streamKeyOwner(bad)).toBeNull();
});
