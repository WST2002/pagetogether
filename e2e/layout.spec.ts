import { expect, test, type Page } from "@playwright/test";

// Nothing may spill sideways on a small phone, in landscape, or with large text.
async function noSidewaysScroll(page: Page, screen: string) {
  await page.waitForTimeout(500);
  // Measured against the phone's real width: on a phone, a page that is too wide zooms out and widens innerWidth with it.
  const width = page.viewportSize()!.width;
  const overflow = await page.evaluate((width) => {
    const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > width + 1);
    return { page: document.documentElement.scrollWidth - width, worst: wide.slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)}`) };
  }, width);
  expect(overflow, screen).toEqual({ page: 0, worst: [] });
}

async function walk(page: Page, afterLoad?: () => Promise<void>) {
  await page.goto("/");
  await page.locator("[data-lang]").first().waitFor();
  await afterLoad?.();
  await noSidewaysScroll(page, "welcome");
  await page.locator('[data-lang="ta"]').click();
  await page.locator("main button").last().click();
  await noSidewaysScroll(page, "home (Tamil)");
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.locator('[role="dialog"] button').first().click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await noSidewaysScroll(page, "result");
  await page.getByTestId("item").nth(1).locator("button").click();
  await noSidewaysScroll(page, "edit form");
  await page.getByTestId("item").nth(1).locator("form button").last().click();
  await page.locator("[data-action=explain]").click();
  await expect(page.getByTestId("explanation")).toBeVisible({ timeout: 90_000 });
  await noSidewaysScroll(page, "explain");
  await page.goBack();
  await page.locator("[data-action=teacher]").click();
  await noSidewaysScroll(page, "teacher");
}

test.describe("small phone 320 px", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  test("every screen fits", async ({ page }) => walk(page));
});

test.describe("phone in landscape", () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  test("every screen fits", async ({ page }) => walk(page));
});

test.describe("large text (200%)", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  // Large text means long pages and several AI calls; give the walk more time.
  test.setTimeout(300_000);
  test("every screen fits", async ({ page }) => {
    // Set after the app has started, the way a browser text-size setting applies (an early inline style breaks hydration).
    await walk(page, () => page.evaluate(() => void (document.documentElement.style.fontSize = "36px")));
  });
});
