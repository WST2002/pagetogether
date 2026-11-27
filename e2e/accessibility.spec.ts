import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function noSeriousIssues(page: Page, screen: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const serious = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${screen}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(serious).toEqual([]);
}

test("every main screen passes WCAG AA checks with no serious issues", async ({ page }) => {
  // Contrast is measured on the settled screen, not halfway through a fade-in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await noSeriousIssues(page, "welcome");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await noSeriousIssues(page, "home");

  await page.locator('[data-sample="maths-fractions"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await noSeriousIssues(page, "consent");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  await noSeriousIssues(page, "result");

  await page.getByRole("button", { name: /Explain this to me/ }).click();
  await expect(page.getByTestId("explanation")).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(1000);
  await noSeriousIssues(page, "explain");

  await page.goBack();
  await page.getByRole("button", { name: /Write to the teacher/ }).click();
  await noSeriousIssues(page, "teacher");
  await page.goBack();
  await page.goBack();
  await page.getByRole("button", { name: "Settings" }).click();
  await noSeriousIssues(page, "settings");
});

test("each new screen puts keyboard focus on its heading, so a screen reader announces it", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await page.getByRole("button", { name: "Settings" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeFocused();

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("main :focus")).toBeVisible();
});
