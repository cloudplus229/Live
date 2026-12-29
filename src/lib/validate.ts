export const CATEGORIES = ["ดนตรี", "พูดคุย", "เกม", "อาหาร", "ศิลปะ", "อื่น ๆ"];
export const MIN_HOST_AGE = 18;
export const MIN_GIFT_AGE = 18;

export class InputError extends Error {}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function parseRegistration(input: Record<string, unknown>, today = new Date()) {
  const username = text(input.username);
  const displayName = text(input.displayName);
  const password = typeof input.password === "string" ? input.password : "";
  const birthDate = text(input.birthDate);
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new InputError("ชื่อผู้ใช้ต้องเป็นอังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว");
  if (displayName.length < 1 || displayName.length > 30) throw new InputError("ชื่อที่แสดงต้องยาว 1 ถึง 30 ตัวอักษร");
  if (password.length < 8 || password.length > 200) throw new InputError("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร");
  const born = /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? new Date(`${birthDate}T00:00:00Z`) : null;
  if (!born || Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== birthDate || born > today || born.getUTCFullYear() < 1900) {
    throw new InputError("วันเกิดไม่ถูกต้อง");
  }
  return { username, displayName, password, birthDate };
}

export function parseRoom(input: Record<string, unknown>) {
  const title = text(input.title);
  const category = text(input.category);
  if (title.length < 1 || title.length > 50) throw new InputError("ชื่อห้องต้องยาว 1 ถึง 50 ตัวอักษร");
  if (!CATEGORIES.includes(category)) throw new InputError("เลือกหมวดก่อน");
  return { title, category };
}

export const MAX_GIFT_QUANTITY = 99;

export function parseGift(input: Record<string, unknown>) {
  const { quantity } = input;
  const giftId = text(input.giftId);
  const key = text(input.key);
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_GIFT_QUANTITY) throw new InputError("จำนวนของขวัญไม่ถูกต้อง");
  if (!giftId || !isUuid(key)) throw new InputError("ข้อมูลไม่ถูกต้อง");
  return { giftId, quantity, key };
}

export const MAX_CHAT_LENGTH = 200;

export function parseChat(input: Record<string, unknown>): string {
  // ตัดอักขระควบคุมและตัวกลับทิศข้อความ ซึ่งใช้ปลอมหรือทำให้แชตของคนอื่นเพี้ยนได้
  const body = text(input.text).replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/\p{Cc}+/gu, " ").trim();
  if (body.length > MAX_CHAT_LENGTH) throw new InputError(`ข้อความต้องยาวไม่เกิน ${MAX_CHAT_LENGTH} ตัวอักษร`);
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(body)) throw new InputError("พิมพ์ข้อความก่อน");
  return body;
}

export function ageOn(birthDate: string, today = new Date()): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  const had = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  return today.getUTCFullYear() - y - (had ? 0 : 1);
}

export const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
