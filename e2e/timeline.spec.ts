import { expect, test } from "@playwright/test";
import { newAdmin, newPage, register, unique } from "./helpers";

// นับโควตาสมัครสมาชิกแยกจากไฟล์อื่น
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.15.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

test("โพสต์ข้อความพร้อมรูปใน Timeline คนอื่นเห็นแต่ลบไม่ได้ เจ้าของและแอดมินลบได้", async ({ page, browser }) => {
  const [first, second] = [`โพสต์แรก ${unique()}`, `โพสต์สอง ${unique()}`];
  await register(page, { name: "มะลิ" });
  await page.goto("/");
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(page.getByRole("button", { name: "โพสต์", exact: true })).toBeDisabled();
  await page.getByLabel("ข้อความ", { exact: true }).fill(first);
  const png = await page.evaluate(() => Object.assign(document.createElement("canvas"), { width: 3000, height: 2000 }).toDataURL("image/png").split(",")[1]);
  await page.getByLabel("เลือกไฟล์รูป").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("img", { name: "รูปที่เลือก" })).toBeVisible();
  await page.getByRole("button", { name: "โพสต์", exact: true }).click();
  const post = page.getByRole("article").filter({ hasText: first });
  await expect(post).toBeVisible();
  await expect(page.getByLabel("ข้อความ", { exact: true })).toHaveValue("");
  const image = post.getByRole("img", { name: "รูปจาก มะลิ" });
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(960);
  const src = (await image.getAttribute("src"))!;
  const path = src.replace("/image", "");
  await page.getByLabel("ข้อความ", { exact: true }).fill(second);
  await page.getByRole("button", { name: "โพสต์", exact: true }).click();
  await expect(page.getByRole("article").filter({ hasText: second })).toBeVisible();

  const guest = await newPage(browser);
  await guest.goto("/timeline");
  await expect(guest.getByRole("article").filter({ hasText: first })).toBeVisible();
  await expect(guest.getByRole("link", { name: "เข้าสู่ระบบเพื่อโพสต์" })).toHaveAttribute("href", "/login?next=/timeline");
  await expect(guest.getByRole("button", { name: /^ลบโพสต์/ })).toHaveCount(0);
  expect((await guest.request.post("/api/posts", { multipart: { text: "x" } })).status()).toBe(401);
  expect((await guest.request.delete(path)).status()).toBe(401);
  const other = await newPage(browser);
  await register(other);
  expect((await other.request.delete(path)).status()).toBe(403);
  expect((await other.request.post("/api/posts", { multipart: { text: " " } })).status()).toBe(400);
  expect((await other.request.post("/api/posts", { multipart: { text: "x", image: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<svg/>") } } })).status()).toBe(400);
  expect((await other.request.post("/api/posts", { multipart: { text: "x", image: { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(300_000, 1) } } })).status()).toBe(413);

  await post.getByRole("button", { name: "ลบโพสต์ของ มะลิ" }).click();
  await post.getByRole("button", { name: "ยืนยันลบ" }).click();
  await expect(post).toHaveCount(0);
  expect((await guest.request.get(src)).status()).toBe(404);

  const admin = await newAdmin(browser);
  await admin.goto("/timeline");
  const other2 = admin.getByRole("article").filter({ hasText: second });
  await other2.getByRole("button", { name: "ลบโพสต์ของ มะลิ" }).click();
  await other2.getByRole("button", { name: "ยืนยันลบ" }).click();
  await expect(other2).toHaveCount(0);
  await admin.goto("/admin/log");
  await expect(admin.getByText(`ลบโพสต์: ${second}`)).toBeVisible();
});
