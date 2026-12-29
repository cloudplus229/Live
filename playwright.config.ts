import { defineConfig } from "@playwright/test";

// ต้องเปิด compose.dev.yml และเว็บที่พอร์ต 3000 ไว้ก่อน หรือตั้ง BASE_URL เป็นที่อยู่อื่น
export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  fullyParallel: true,
  workers: 3,
  projects: [
    { name: "main", testIgnore: /settings/ },
    { name: "settings", testMatch: /settings/, dependencies: ["main"] },
  ],
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    ignoreHTTPSErrors: !!process.env.BASE_URL,
    viewport: { width: 390, height: 844 },
    permissions: ["camera", "microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
});
