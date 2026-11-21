import { expect, test, type Page } from "@playwright/test";

// Nothing may spill sideways on a small phone, in landscape, or with large text.
async function noSidewaysScroll(page: Page, screen: string) {
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(() => {
    const wide = [...document.querySelectorAll("main *")].filter((el) => el.getBoundingClientRect().right > innerWidth + 1);
    return { page: document.documentElement.scrollWidth - innerWidth, worst: wide.slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)}`) };
  });
  expect(overflow, screen).toEqual({ page: 0, worst: [] });
}

async function walk(page: Page) {
  await page.goto("/");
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
  await page.locator("main button", { hasText: "💡" }).click();
  await expect(page.getByTestId("explanation")).toBeVisible({ timeout: 90_000 });
  await noSidewaysScroll(page, "explain");
  await page.goBack();
  await page.locator("main button", { hasText: "✉️" }).click();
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
  test("every screen fits", async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        document.documentElement.style.fontSize = "36px";
      });
    });
    await walk(page);
  });
});
