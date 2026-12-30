function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`ต้องตั้งค่า ${name}`);
  return value;
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get mediaSecret() {
    const secret = required("MEDIA_SECRET");
    if (secret.length < 32) throw new Error("MEDIA_SECRET ต้องยาวอย่างน้อย 32 ตัวอักษร");
    return secret;
  },
  /** ที่อยู่ของเว็บที่ผู้ใช้เห็น ไม่มี / ต่อท้าย */
  get publicUrl() {
    return process.env.PUBLIC_URL || "http://localhost:3000";
  },
  /** null เมื่อยังไม่ได้ตั้งค่า ซึ่งซ่อนปุ่ม Google ทั้งหมด */
  get google() {
    const id = process.env.GOOGLE_CLIENT_ID;
    const secret = process.env.GOOGLE_CLIENT_SECRET;
    return id && secret ? { id, secret } : null;
  },
};
