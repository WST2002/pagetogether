import { defineConfig, devices } from "@playwright/test";

// Local runs use the dev server (its App Check debug token lets the real AI calls through).
// BASE_URL=https://... runs the same tests against the deployed site.
const baseURL = process.env.BASE_URL ?? "http://localhost:3111";

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Every test starts with the first-time guide already seen; e2e/tour.spec.ts turns it back on.
    storageState: { cookies: [], origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: "pagetogether.tourDone", value: "1" }] }] },
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "laptop", use: { viewport: { width: 1280, height: 800 }, browserName: "chromium" } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npx next dev -p 3111", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
