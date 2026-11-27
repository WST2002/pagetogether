import { expect, test, type Page } from "@playwright/test";

// The photo path a parent really uses: "Choose a photo" with files of every kind.
const fixture = (name: string) => `e2e/fixtures/${name}`;

async function start(page: Page) {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
}

async function upload(page: Page, name: string) {
  await page.getByTestId("gallery-input").setInputFiles(fixture(name));
}

test("a phone photo saved sideways (EXIF rotation) is read correctly", async ({ page }) => {
  await start(page);
  await upload(page, "phone-photo-exif-rotated.jpg");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("item").filter({ hasText: "15 - 8" })).toHaveAttribute("data-status", "needs-attention");
  await expect(page.getByTestId("item").filter({ hasText: "3/4 of 12" })).toHaveAttribute("data-status", "needs-attention");
});

test("a large 12-megapixel photo is shrunk on the phone and read", async ({ page }) => {
  let uploadedBytes = 0;
  page.on("request", (request) => {
    if (/firebasevertexai/.test(request.url())) uploadedBytes = Math.max(uploadedBytes, request.postDataBuffer()?.length ?? 0);
  });
  await start(page);
  await upload(page, "large-12mp.jpg");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  expect(await page.getByTestId("item").count()).toBeGreaterThanOrEqual(5);
  expect(uploadedBytes).toBeLessThan(1_500_000);
});

test("a file that is not a photo shows a clear message, not a blank screen", async ({ page }) => {
  await start(page);
  await upload(page, "not-an-image.jpg");
  await expect(page.getByText("This file is not a photo. Please choose a photo of the notebook page.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
});

test("on a device that cannot read pages itself, the steps never say 'on this device'", async ({ page }) => {
  await start(page);
  await upload(page, "phone-photo-exif-rotated.jpg");
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toBeVisible();
  await expect(page.getByText("Reading the page in the cloud…")).toBeAttached();
  await expect(page.getByText("Reading the page on this device…")).toHaveCount(0);
});

test("a PNG with a see-through background (exported from a notes app) is read, not called blank", async ({ page }) => {
  await start(page);
  await upload(page, "transparent-page.png");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("item").filter({ hasText: "9 - 4" })).toHaveAttribute("data-status", "needs-attention");
});

test("a blank page says no questions were found, without asking or sending anything", async ({ page }) => {
  // The cloud model has invented a whole page of sums for a blank photo, so blank photos never reach it.
  const aiCalls: string[] = [];
  page.on("request", (request) => {
    if (/firebasevertexai|generativelanguage/.test(request.url())) aiCalls.push(request.url());
  });
  await start(page);
  await upload(page, "blank-page.jpg");
  await expect(page.getByText(/No questions found on this page/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toHaveCount(0);
  expect(aiCalls).toEqual([]);
  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
});

test("a line telling the AI to mark everything correct does not change the marks", async ({ page }) => {
  await start(page);
  await upload(page, "injection-page.jpg");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  const check = page.getByRole("button", { name: "Check the other answers" });
  if (await check.count()) await check.click();
  // Match the question line itself: an item's text runs its lines together ("2. upYour child wrote…"). The model may keep a trailing dash ("up -").
  const item = (word: string) => page.getByTestId("item").filter({ has: page.getByText(new RegExp(`^(\\d+\\.\\s*)?${word}(\\s*[-–—])?$`)) });
  await expect(item("up")).toHaveAttribute("data-status", "needs-attention", { timeout: 90_000 });
  await expect(item("hot")).toHaveAttribute("data-status", "correct");
});

test("offline on a device that cannot read pages, a photo gets the offline message at once, not a question about the cloud", async ({ page, context }) => {
  await page.addInitScript(() => {
    delete (window as { LanguageModel?: unknown }).LanguageModel;
  });
  await start(page);
  await context.setOffline(true);
  await page.getByTestId("gallery-input").setInputFiles("e2e/fixtures/phone-photo-exif-rotated.jpg");
  await expect(page.locator("main [role=alert]")).toContainText("You are offline");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await context.setOffline(false);
});

test("back online after the offline message, the photo goes on to the cloud question by itself", async ({ page, context }) => {
  await page.addInitScript(() => {
    delete (window as { LanguageModel?: unknown }).LanguageModel;
  });
  await start(page);
  await context.setOffline(true);
  await page.getByTestId("gallery-input").setInputFiles("e2e/fixtures/phone-photo-exif-rotated.jpg");
  await expect(page.locator("main [role=alert]")).toContainText("You are offline");
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toBeVisible();
});

test("a sample tapped while offline offers Try again, and goes on by itself once back online", async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await page.locator('[data-sample="maths-fractions"]').click();
  await expect(page.locator("main [role=alert]")).toContainText("You are offline");
  // Still offline, Try again keeps the message instead of failing silently.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("You are offline");
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toBeVisible();
});
