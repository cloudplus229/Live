import { expect, test } from "vitest";
import { decrypt, encrypt } from "./secret";

const secret = "s".repeat(32);

test("ถอดรหัสได้เฉพาะความลับและงานเดิม และรู้เมื่อข้อมูลถูกแก้", () => {
  const sealed = encrypt("รหัส ผ่าน", "smtp", secret);
  expect(decrypt(sealed, "smtp", secret)).toBe("รหัส ผ่าน");
  expect(encrypt("รหัส ผ่าน", "smtp", secret)).not.toBe(sealed);
  expect(decrypt(sealed, "smtp", "x".repeat(32))).toBeNull();
  expect(decrypt(sealed, "other", secret)).toBeNull();
  const bytes = Buffer.from(sealed, "base64url");
  bytes[bytes.length - 1] ^= 1;
  expect(decrypt(bytes.toString("base64url"), "smtp", secret)).toBeNull();
  expect(decrypt("", "smtp", secret)).toBeNull();
});
