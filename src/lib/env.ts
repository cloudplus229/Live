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
  get mediaApiUrl() {
    return process.env.MEDIA_API_URL || "http://127.0.0.1:9997";
  },
  get mediaPublicUrl() {
    return (process.env.MEDIA_PUBLIC_URL || "").replace(/\/$/, "");
  },
};
