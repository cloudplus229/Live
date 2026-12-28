import { randomBytes, scrypt, type ScryptOptions } from "node:crypto";
import { safeEqual } from "./token";

const OPTIONS: ScryptOptions = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

const derive = (password: string, salt: string) =>
  new Promise<string>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, OPTIONS, (e, key) => (e ? reject(e) : resolve(key.toString("base64url")))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  return `${salt}.${await derive(password, salt)}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt = "", key = ""] = stored.split(".");
  return safeEqual(await derive(password, salt), key);
}
