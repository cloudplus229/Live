export const CATEGORIES = ["ดนตรี", "พูดคุย", "เกม", "อาหาร", "ศิลปะ", "อื่น ๆ"];
export const MIN_HOST_AGE = 18;
export const MIN_GIFT_AGE = 18;
/** เหรียญทดลองที่ได้ตอนสมัคร และรับเพิ่มได้วันละครั้ง */
export const TRIAL_COINS = 10;

export class InputError extends Error {}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function parseDisplayName(input: Record<string, unknown>): string {
  const displayName = text(input.displayName);
  if (displayName.length < 1 || displayName.length > 30) throw new InputError("ชื่อที่แสดงต้องยาว 1 ถึง 30 ตัวอักษร");
  return displayName;
}

/** รับเฉพาะปลายทางที่รู้จัก เพื่อไม่ให้ลิงก์พาออกไปเว็บอื่น */
export function safeNext(wanted: unknown): string {
  return typeof wanted === "string" && (["/go-live", "/me", "/level", "/timeline", "/admin"].includes(wanted) || /^\/room\/[0-9a-f-]{36}$/.test(wanted)) ? wanted : "/";
}

/** เบอร์ไทยที่ขึ้นต้นด้วย 0 หรือเบอร์ที่มีรหัสประเทศ คืนแบบ +66812345678 */
export function parsePhone(value: unknown): string {
  const phone = text(value).replace(/[\s().-]/g, "").replace(/^00/, "+").replace(/^\+660/, "+66").replace(/^0/, "+66");
  if (!(phone.startsWith("+66") ? /^\+66[1-9]\d{7,8}$/ : /^\+[1-9]\d{7,14}$/).test(phone)) throw new InputError("เบอร์โทรไม่ถูกต้อง ตัวอย่าง 0812345678");
  return phone;
}

export function parseEmail(value: unknown): string {
  const email = text(value).toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(email)) throw new InputError("อีเมลไม่ถูกต้อง");
  return email;
}

/** password เป็น null เมื่อต้องการใช้รหัสเดิม */
export function parseMail(input: Record<string, unknown>) {
  const { port } = input;
  const host = text(input.host).toLowerCase();
  const username = text(input.username);
  const fromName = text(input.fromName);
  if (host.length > 253 || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) throw new InputError("ชื่อเซิร์ฟเวอร์ SMTP ไม่ถูกต้อง ตัวอย่าง smtp.gmail.com");
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) throw new InputError("พอร์ตต้องเป็นตัวเลข 1 ถึง 65535");
  if (username.length > 254 || /\p{Cc}/u.test(username)) throw new InputError("ชื่อผู้ใช้ SMTP ไม่ถูกต้อง");
  if (fromName.length < 1 || fromName.length > 50 || /\p{Cc}/u.test(fromName)) throw new InputError("ชื่อผู้ส่งต้องยาว 1 ถึง 50 ตัวอักษร");
  let password = typeof input.password === "string" && input.password !== "" ? input.password : null;
  if (password && password.length > 500) throw new InputError("รหัสผ่าน SMTP ยาวเกินไป");
  // Google แสดงรหัสผ่านสำหรับแอปแบบเว้นวรรคทุก 4 ตัว
  if (password && host === "smtp.gmail.com") password = password.replace(/\s/g, "");
  return { host, port, username, password, fromName, fromAddress: parseEmail(input.fromAddress) };
}

/** ช่องที่ไม่ได้ส่งมาเป็น null เพราะแอปรุ่นแรกยังไม่มีสองช่องนี้ แต่ถ้าส่งมาต้องถูกต้อง */
export const parseContact = (input: Record<string, unknown>) => ({
  email: input.email === undefined ? null : parseEmail(input.email),
  phone: input.phone === undefined ? null : parsePhone(input.phone),
});

export function parseProfile(input: Record<string, unknown>, today = new Date()) {
  const username = text(input.username);
  const birthDate = text(input.birthDate);
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new InputError("ชื่อผู้ใช้ต้องเป็นอังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว");
  const displayName = parseDisplayName(input);
  const born = /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? new Date(`${birthDate}T00:00:00Z`) : null;
  if (!born || Number.isNaN(born.getTime()) || born.toISOString().slice(0, 10) !== birthDate || born > today || born.getUTCFullYear() < 1900) {
    throw new InputError("วันเกิดไม่ถูกต้อง");
  }
  return { username, displayName, birthDate, ...parseContact(input) };
}

export function parseRegistration(input: Record<string, unknown>, today = new Date()) {
  const profile = parseProfile(input, today);
  const password = typeof input.password === "string" ? input.password : "";
  if (password.length < 8 || password.length > 200) throw new InputError("รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร");
  return { ...profile, password };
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
  const { quantity, price } = input;
  const giftId = text(input.giftId);
  const key = text(input.key);
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_GIFT_QUANTITY) throw new InputError("จำนวนของขวัญไม่ถูกต้อง");
  if (!giftId || !isUuid(key)) throw new InputError("ข้อมูลไม่ถูกต้อง");
  // หน้าเว็บรุ่นก่อนไม่ได้ส่งราคามา
  if (price !== undefined && typeof price !== "number") throw new InputError("ข้อมูลไม่ถูกต้อง");
  return { giftId, quantity, price, key };
}

export const MAX_CHAT_LENGTH = 200;

export function parseChat(input: Record<string, unknown>): string {
  // ตัดอักขระควบคุมและตัวกลับทิศข้อความ ซึ่งใช้ปลอมหรือทำให้แชตของคนอื่นเพี้ยนได้
  const body = text(input.text).replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/\p{Cc}+/gu, " ").trim();
  if (body.length > MAX_CHAT_LENGTH) throw new InputError(`ข้อความต้องยาวไม่เกิน ${MAX_CHAT_LENGTH} ตัวอักษร`);
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(body)) throw new InputError("พิมพ์ข้อความก่อน");
  return body;
}

export const MAX_POST_LENGTH = 500;

/** เก็บการขึ้นบรรทัดใหม่ไว้ แต่เว้นว่างติดกันได้ไม่เกินหนึ่งบรรทัด */
export function parsePost(value: unknown, hasImage: boolean): string {
  const body = text(value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[^\P{Cc}\n]+/gu, " ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
  if (body.length > MAX_POST_LENGTH) throw new InputError(`โพสต์ต้องยาวไม่เกิน ${MAX_POST_LENGTH} ตัวอักษร`);
  if (/[\p{L}\p{N}\p{P}\p{S}]/u.test(body)) return body;
  if (!hasImage) throw new InputError("พิมพ์ข้อความหรือเลือกรูปก่อน");
  return "";
}

export function ageOn(birthDate: string, today = new Date()): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  const had = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  return today.getUTCFullYear() - y - (had ? 0 : 1);
}

export const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

export const EFFECTS = { float: "ลอยขึ้น", spotlight: "เด้งกลางจอ", drive: "วิ่งผ่านจอ", launch: "พุ่งขึ้นฟ้า" };
export type GiftInput = { name: string; price: number; active: boolean; effect: keyof typeof EFFECTS; image: string; animation: string | null };

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** คูณ MAX_GIFT_QUANTITY แล้วต้องไม่เกินช่อง integer ใน gift_sends.coins */
export const MAX_GIFT_PRICE = 1_000_000;

export function parseGiftInput(input: Record<string, unknown>): GiftInput {
  const name = text(input.name);
  const { price, active } = input;
  const effect = text(input.effect) as GiftInput["effect"];
  const image = text(input.image);
  if (name.length < 1 || name.length > 20) throw new InputError("ชื่อของขวัญต้องยาว 1 ถึง 20 ตัวอักษร");
  if (typeof price !== "number" || !Number.isInteger(price) || price < 1 || price > MAX_GIFT_PRICE) throw new InputError("ราคาต้องเป็นจำนวนเต็ม 1 ถึง 1,000,000 เหรียญ");
  if (!Object.hasOwn(EFFECTS, effect) || typeof active !== "boolean") throw new InputError("ข้อมูลไม่ถูกต้อง");
  if (!image) throw new InputError("เลือกภาพของขวัญก่อน");
  return { name, price, active, effect, image, animation: text(input.animation) || null };
}

export const MAX_COIN_CHANGE = 10_000_000;

/** amount ติดลบคือหักเหรียญ */
export function parseCoins(input: Record<string, unknown>) {
  const { amount } = input;
  const note = text(input.note);
  const key = text(input.key);
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_COIN_CHANGE) throw new InputError("จำนวนเหรียญต้องเป็นจำนวนเต็ม 1 ถึง 10,000,000");
  if (note.length < 1 || note.length > 200) throw new InputError("ใส่เหตุผลหรือเลขอ้างอิง ไม่เกิน 200 ตัวอักษร");
  if (!isUuid(key)) throw new InputError("ข้อมูลไม่ถูกต้อง");
  return { amount, note, key };
}

export type BannerInput = { title: string; link: string | null };

/** ลิงก์ต้องเป็นหน้าในเว็บนี้หรือ https เท่านั้น กัน javascript: และ //เว็บอื่น */
export function parseBanner(input: Record<string, unknown>): BannerInput {
  const title = text(input.title);
  const link = text(input.link);
  if (title.length < 1 || title.length > 80) throw new InputError("ข้อความบนภาพต้องยาว 1 ถึง 80 ตัวอักษร");
  const ok = link === "" || (link.length <= 500 && (/^\/(?![/\\])[^\s\\]*$/.test(link) || (/^https:\/\/[^\s\\]+$/.test(link) && URL.canParse(link))));
  if (!ok) throw new InputError("ลิงก์ต้องขึ้นต้นด้วย / หรือ https://");
  return { title, link: link || null };
}

/** เลขรายการจากที่อยู่หน้าเว็บ ค่าที่ไม่ใช่ตัวเลขถือว่าไม่ได้ระบุ */
export const beforeFrom = (value: unknown) => (typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : undefined);

export const MAX_SEARCH = 50;
