import { expect, test, type Page } from "@playwright/test";
import { newAdmin, newPage, register, unique, username } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.8.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

test.describe.configure({ mode: "serial" });

// ค่านี้มีผลกับทุกคนที่สมัครระหว่างนั้น playwright.config.ts จึงรันไฟล์นี้หลังไฟล์อื่นจบแล้ว
test("ปิดสิทธิ์ไลฟ์ของสมาชิกใหม่ได้ คนเดิมไม่เปลี่ยน", async ({ browser }) => {
  const admin = await newAdmin(browser);
  const set = async (on: boolean) => expect((await admin.request.post("/api/admin/settings", { data: { newUsersCanHost: on } })).ok()).toBe(true);
  const late = await newPage(browser);
  await set(false);
  try {
    const name = unique();
    await late.request.post("/api/auth/register", { data: { username: name, displayName: "มาใหม่", password: "password-123", birthDate: "1995-05-05" } });
  } finally {
    await set(true);
  }
  await late.goto("/go-live");
  await expect(late.getByText("บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์")).toBeVisible();
  await admin.goto("/go-live");
  await expect(admin.getByLabel("ชื่อห้อง")).toBeVisible();
});

test.describe("ยืนยันอีเมล", () => {
  // ต้องเปิดเว็บพร้อม e2e/fake-smtp.mjs วิธีเปิดอยู่ใน README
  test.skip(!process.env.FAKE_SMTP, "ต้องเปิดเว็บกับเครื่องส่งอีเมลจำลอง");

  const mails = async (to: string): Promise<string[]> => (await fetch(`http://127.0.0.1:2526/?to=${encodeURIComponent(to)}`)).json();
  const latestCode = async (to: string) => /\d{6}/.exec((await mails(to)).at(-1)!)![0];
  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
  let admin: Page;
  const toggle = () => admin.getByRole("switch", { name: "ยืนยันอีเมลตอนสมัคร" });

  test.beforeAll(async ({ browser }) => {
    admin = await newAdmin(browser);
  });
  test.afterAll(async () => {
    expect((await admin.request.post("/api/admin/settings", { data: { verifyEmail: false } })).ok()).toBe(true);
  });

  test("เปิดได้เมื่อส่งอีเมลทดสอบถึงแอดมินได้จริงเท่านั้น", async () => {
    const save = (email: string) => admin.request.post("/api/me/contact", { data: { email } });
    await save(`reject-${unique()}@example.com`);
    await admin.goto("/admin/users");
    await toggle().click();
    await expect(admin.getByText(/ส่งอีเมลทดสอบไม่สำเร็จ/)).toBeVisible();
    await expect(toggle()).toHaveAttribute("aria-checked", "false");
    const email = `${unique()}@example.com`;
    await save(email);
    await toggle().click();
    await expect(toggle()).toHaveAttribute("aria-checked", "true");
    expect(await mails(email)).toHaveLength(1);
    await admin.goto("/admin/log");
    await expect(admin.getByText("เปิดการยืนยันอีเมลตอนสมัคร").first()).toBeVisible();
  });

  test("สมัครได้เมื่อใส่รหัสถูก แก้อีเมลและขอรหัสใหม่ได้", async ({ page }) => {
    const name = unique();
    const email = `${unique()}@example.com`;
    await page.goto("/login?next=/me");
    await page.getByRole("button", { name: "ยังไม่มีบัญชี สมัครสมาชิก" }).click();
    await page.getByLabel("ชื่อผู้ใช้").fill(name);
    await page.getByLabel("ชื่อที่แสดง").fill("มะลิ");
    await page.getByLabel(/^รหัสผ่าน/).fill("password-123");
    await page.getByLabel("อีเมล").fill(`typo-${email}`);
    await page.getByLabel("เบอร์โทร").fill("081-234-5678");
    await page.getByLabel(/^วันเกิด/).fill("1995-05-05");
    const submit = page.getByRole("button", { name: "สมัครสมาชิก", exact: true });
    await submit.click();
    await expect(page.getByText(`typo-${email}`)).toBeVisible();
    await page.getByRole("button", { name: "แก้อีเมล" }).click();
    await expect(page.getByLabel("ชื่อผู้ใช้")).toHaveValue(name);
    await page.getByLabel("อีเมล").fill(email);
    await submit.click();
    const code = page.getByLabel("รหัสยืนยัน");
    const confirm = page.getByRole("button", { name: "ยืนยันและสมัคร" });
    await expect(code).toBeVisible();
    await code.fill(wrong(await latestCode(email)));
    await confirm.click();
    await expect(page.getByText("รหัสไม่ถูกต้อง ตรวจในอีเมลอีกครั้ง")).toBeVisible();
    expect(await (await page.request.get("/api/me")).json()).toEqual({ me: null });
    await page.getByRole("button", { name: "ส่งรหัสใหม่" }).click();
    await expect(page.getByText(/ส่งรหัสใหม่แล้ว/)).toBeVisible();
    await code.fill(await latestCode(email));
    await confirm.click();
    await page.waitForURL((url) => url.pathname === "/me");
    expect((await (await page.request.get("/api/me")).json()).me).toMatchObject({ email, emailVerified: true, phone: "+66812345678" });

    await admin.goto("/admin/users?q=" + encodeURIComponent(email));
    await admin.getByRole("link", { name: `@${name}` }).click();
    await expect(admin.getByText("ยืนยันแล้ว")).toBeVisible();
    await expect(admin.getByText("081-234-5678")).toBeVisible();
  });

  test("รหัสเดาเกินห้าครั้งไม่ได้ ใช้กับอีเมลอื่นไม่ได้ และแอปรุ่นเก่าได้ข้อความชัดเจน", async ({ request }) => {
    const email = `${unique()}@example.com`;
    const data = { username: unique(), displayName: "ก", password: "password-123", birthDate: "1995-05-05", email, phone: "0812345678" };
    const post = (change: object) => request.post("/api/auth/register", { data: { ...data, ...change } });
    const old = await post({ email: undefined, phone: undefined });
    expect(old.status()).toBe(400);
    expect((await old.json()).error).toContain("อัปเดตแอป");

    const { verify: verification } = await (await post({})).json();
    const code = await latestCode(email);
    expect((await post({ verification, code, email: `x${email}` })).status()).toBe(410);
    const guesses = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(() => post({ verification, code: wrong(code) })));
    expect(guesses.map((r) => r.status()).sort()).toEqual([400, 400, 400, 400, 400, 410, 410]);
    expect((await post({ verification, code })).status()).toBe(410);

    const again = await (await post({})).json();
    expect((await post({ verification: again.verify, code: await latestCode(email) })).status()).toBe(200);
    expect((await post({ username: unique() })).status()).toBe(409);
  });

  test("สมาชิกเดิมยังเข้าได้ และยืนยันอีเมลเองในหน้าตั้งค่า", async ({ browser }) => {
    const set = (on: boolean) => admin.request.post("/api/admin/settings", { data: { verifyEmail: on } });
    await set(false);
    const page = await newPage(browser);
    await register(page);
    const name = await username(page);
    expect((await set(true)).ok()).toBe(true);
    expect((await page.request.post("/api/auth/login", { data: { username: name, password: "password-123" } })).ok()).toBe(true);

    await page.goto("/me/settings");
    const email = `${unique()}@example.com`;
    await page.getByLabel("อีเมล").fill(email);
    await page.getByRole("button", { name: "บันทึกและยืนยันอีเมล" }).click();
    const code = page.getByLabel("รหัสยืนยัน");
    await expect(code).toBeVisible();
    await code.fill(await latestCode(email));
    await page.getByRole("button", { name: "ยืนยันอีเมล", exact: true }).click();
    await expect(page.getByText("อีเมล (ยืนยันแล้ว)")).toBeVisible();
    const other = await newPage(browser);
    expect(JSON.stringify(await (await other.request.get("/api/rooms")).json())).not.toContain("@example.com");
  });
});
