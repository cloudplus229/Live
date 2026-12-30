// จำลองปลายทางแลกโทเคนของ Google สำหรับ e2e/google.spec.ts โหลดด้วย NODE_OPTIONS ตอนเปิดเว็บ ห้ามใช้กับเซิร์ฟเวอร์จริง
import { createHash } from "node:crypto";

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input?.url ?? input) !== "https://oauth2.googleapis.com/token") return real(input, init);
  const form = new URLSearchParams(init.body);
  // code ที่เทสต์สร้างคือข้อมูลที่ Google จะจำไว้ตอนผู้ใช้กดยอมรับ
  const grant = JSON.parse(Buffer.from(form.get("code"), "base64url").toString());
  const ok =
    form.get("client_id") === grant.client_id &&
    form.get("client_secret") === process.env.GOOGLE_CLIENT_SECRET &&
    form.get("redirect_uri") === grant.redirect_uri &&
    createHash("sha256").update(form.get("code_verifier")).digest("base64url") === grant.code_challenge;
  if (!ok) return Response.json({ error: "invalid_grant" }, { status: 400 });
  const claims = { iss: "https://accounts.google.com", aud: grant.client_id, exp: Math.floor(Date.now() / 1000) + 3600, nonce: grant.nonce, sub: grant.sub, name: grant.name, email: `${grant.sub}@example.com`, email_verified: true };
  return Response.json({ id_token: `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
};
