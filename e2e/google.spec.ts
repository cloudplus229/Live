import { expect, test, type Page } from "@playwright/test";
import { newAdmin, newPage, register, unique, username } from "./helpers";

// ต้องเปิดเว็บพร้อม e2e/fake-google.mjs วิธีเปิดอยู่ใน README
test.skip(!process.env.FAKE_GOOGLE, "ต้องเปิดเว็บกับ Google จำลอง");
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

const START = /\/api\/auth\/google\?/;

/** แทนหน้าเลือกบัญชีของ Google ด้วยการตอบกลับทันที ดักที่จุดเริ่ม เพราะ Playwright ดักปลายทางของ redirect ไม่ได้ */
async function answerAs(page: Page, account: { sub: string; name: string } | "cancel", change: Record<string, string> = {}) {
  await page.unroute(START);
  await page.route(START, async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    const google = new URL(response.headers().location);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const asked = Object.fromEntries(google.searchParams);
    expect(asked).toMatchObject({ response_type: "code", scope: "openid email profile", code_challenge_method: "S256" });
    const answer: Record<string, string> = account === "cancel" ? { error: "access_denied" } : { code: Buffer.from(JSON.stringify({ ...asked, ...account })).toString("base64url") };
    await route.fulfill({ response, headers: { ...response.headers(), location: `${asked.redirect_uri}?${new URLSearchParams({ state: asked.state, ...answer, ...change })}` } });
  });
}

const button = (page: Page) => page.getByRole("link", { name: "ดำเนินการต่อด้วย Google" });
const at = (page: Page, path: string) => page.waitForURL((url) => url.pathname === path);

async function signUp(page: Page, account: { sub: string; name: string }) {
  await answerAs(page, account);
  await page.goto("/login?next=/me");
  await button(page).click();
  await at(page, "/login/google");
  await page.getByLabel("ชื่อผู้ใช้").fill(unique());
  await expect(page.getByText(`${account.sub}@example.com`)).toBeVisible();
  await page.getByLabel("เบอร์โทร").fill("0812345678");
  await page.getByLabel(/^วันเกิด/).fill("1995-05-05");
  await page.getByRole("button", { name: "สมัครสมาชิก" }).click();
  await at(page, "/me");
}

test("สมัครด้วย Google แล้วเข้าสู่ระบบครั้งต่อไปได้เลย", async ({ page, browser }) => {
  const account = { sub: unique(), name: "มะลิ กูเกิล" };
  await signUp(page, account);
  await expect(page.getByText("มะลิ กูเกิล").first()).toBeVisible();
  const { me } = await (await page.request.get("/api/me")).json();
  expect(me).toMatchObject({ email: `${account.sub}@example.com`, emailVerified: true, phone: "+66812345678" });
  const name = await username(page);

  const again = await newPage(browser);
  await answerAs(again, account);
  await again.goto("/login?next=/me");
  await button(again).click();
  await at(again, "/me");
  expect(await username(again)).toBe(name);
  // บัญชีนี้ไม่มีรหัสผ่าน จึงเข้าด้วยรหัสผ่านไม่ได้
  expect((await again.request.post("/api/auth/login", { data: { username: name, password: "" } })).status()).toBe(401);
});

test("เชื่อมบัญชีเดิมกับ Google แล้วเข้าได้ทั้งสองทาง", async ({ page, browser }) => {
  const account = { sub: unique(), name: "ชื่ออื่น" };
  await register(page);
  const name = await username(page);
  await answerAs(page, account);
  await page.goto("/me/settings");
  await page.getByRole("link", { name: "เชื่อมบัญชี Google" }).click();
  await expect(page.getByText("เชื่อมแล้ว")).toBeVisible();

  const again = await newPage(browser);
  await answerAs(again, account);
  await again.goto("/login?next=/me");
  await button(again).click();
  await at(again, "/me");
  expect(await username(again)).toBe(name);
  expect((await again.request.post("/api/auth/login", { data: { username: name, password: "password-123" } })).ok()).toBe(true);

  // Google บัญชีเดียวเชื่อมกับสมาชิกสองคนไม่ได้
  const other = await newPage(browser);
  await register(other);
  await answerAs(other, account);
  await other.goto("/me/settings");
  await other.getByRole("link", { name: "เชื่อมบัญชี Google" }).click();
  await expect(other.getByText("บัญชี Google นี้เชื่อมกับสมาชิกคนอื่นแล้ว")).toBeVisible();
});

test("ยกเลิก หรือคำตอบถูกแก้ระหว่างทาง ไม่ได้เข้าสู่ระบบ", async ({ page }) => {
  const account = { sub: unique(), name: "มะลิ" };
  const error = page.locator(".login-error");
  await answerAs(page, "cancel");
  await page.goto("/login?next=/me");
  await button(page).click();
  await at(page, "/login");
  await expect(button(page)).toBeVisible();
  await expect(error).toHaveCount(0);

  await answerAs(page, account, { state: "forged" });
  await button(page).click();
  await expect(error).toHaveText("ใช้เวลานานเกินไป กดดำเนินการต่อด้วย Google อีกครั้ง");

  // code ที่ออกให้คำขออื่นใช้แทนกันไม่ได้
  await answerAs(page, account, { code: Buffer.from(JSON.stringify({ ...account, code_challenge: "x" })).toString("base64url") });
  await button(page).click();
  await expect(error).toHaveText("เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง");

  const direct = await page.request.post("/api/auth/google/register", { data: { username: unique(), displayName: "x", birthDate: "1995-05-05", sub: account.sub } });
  expect(direct.status()).toBe(401);
});

test("บัญชีที่ถูกระงับเข้าด้วย Google ไม่ได้", async ({ page, browser }) => {
  const account = { sub: unique(), name: "ถูกระงับ" };
  await signUp(page, account);
  const name = await username(page);
  const admin = await newAdmin(browser);
  await admin.goto(`/admin/users?q=${name}`);
  const id = (await admin.locator('a[href^="/admin/users/"]').first().getAttribute("href"))!.split("/").at(-1);
  expect((await admin.request.post(`/api/admin/users/${id}`, { data: { banned: true } })).ok()).toBe(true);

  await page.goto("/login");
  await button(page).click();
  await expect(page.locator(".login-error")).toHaveText("บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลระบบ");
});
