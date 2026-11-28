import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// A first-time parent: no guide seen yet.
test.use({ storageState: { cookies: [], origins: [] } });

async function readMaths(page: Page) {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
}

test("the first result page opens Pagey's guide, which walks every step and closes", async ({ page }) => {
  await readMaths(page);
  const tour = page.getByTestId("tour");
  await expect(tour).toContainText("Hi, I'm Pagey!");
  await expect(tour).toContainText("Step 1 of");
  await expect(tour.getByRole("button", { name: "Listen" })).toBeVisible();
  const total = Number((await tour.getByText(/Step 1 of \d+/).textContent())?.match(/of (\d+)/)?.[1]);
  expect(total).toBeGreaterThanOrEqual(5);

  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour).toContainText("These boxes count the answers");
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(tour).toContainText("Hi, I'm Pagey!");

  // Every step keeps its buttons on screen, so a parent can always go on.
  for (let i = 1; i < total; i++) {
    await expect(tour.getByRole("button", { name: "Next" })).toBeInViewport();
    await tour.getByRole("button", { name: "Next" }).click();
  }
  await expect(tour).toContainText("Ask your child three easy questions");
  await expect(tour.getByRole("button", { name: "Got it" })).toBeInViewport();
  await tour.getByRole("button", { name: "Got it" }).click();
  await expect(tour).toBeHidden();

  // Seen once: another page does not open it again.
  await page.getByRole("button", { name: "Check another page" }).click();
  await page.locator('[data-sample="english-words"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("tour")).toBeHidden();
});

test("the guide can be skipped or closed with Escape, and Settings brings it back", async ({ page }) => {
  await readMaths(page);
  const tour = page.getByTestId("tour");
  await expect(tour).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();

  await page.getByRole("button", { name: "Check another page" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  // The guide opens right away on the page just checked.
  await page.getByRole("button", { name: "Show the guide again" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible();
  await expect(tour).toBeVisible();
  await tour.getByRole("button", { name: "Skip this guide" }).click();
  await expect(tour).toBeHidden();

  // After a reload only the saved pages are left: the guide opens on the newest one.
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Show the guide again" }).click();
  await expect(tour).toBeVisible();
  await expect(page.getByTestId("item").first()).toBeVisible();
  await tour.getByRole("button", { name: "Skip this guide" }).click();
});

test("with no page checked yet, the button shows the guide at once on a ready sample page", async ({ page }) => {
  const aiCalls: string[] = [];
  page.on("request", (request) => {
    if (/firebasevertexai|generativelanguage/.test(request.url())) aiCalls.push(request.url());
  });
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Show the guide again" }).click();
  await expect(page.getByTestId("tour")).toBeVisible({ timeout: 3000 });
  await expect(page.getByText("Preparing the photo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toHaveCount(0);
  await expect(page.getByTestId("item")).toHaveCount(5);
  // Marked as a sample, so a parent never takes it for their own child's result.
  await expect(page.getByTestId("sample-badge")).toHaveText("Sample page");
  await expect(page.getByTestId("source-badge")).toHaveCount(0);
  expect(aiCalls).toEqual([]);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back" }).click();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Earlier pages" })).toBeVisible();
  await expect(page.getByText("Pages you check will appear here.")).toBeVisible();
});

test("the guide passes WCAG AA checks", async ({ page }) => {
  await readMaths(page);
  await expect(page.getByTestId("tour")).toBeVisible();
  await page.waitForTimeout(600);
  const results = await new AxeBuilder({ page }).include('[data-testid="tour"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("on the smallest phone with large text, every step's buttons stay on screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await readMaths(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = "28px"));
  const tour = page.getByTestId("tour");
  await expect(tour).toBeVisible();
  const total = Number((await tour.getByText(/Step 1 of \d+/).textContent())?.match(/of (\d+)/)?.[1]);
  for (let i = 1; i < total; i++) {
    await expect(tour.getByRole("button", { name: "Next" })).toBeInViewport();
    await tour.getByRole("button", { name: "Next" }).click();
  }
  await expect(tour.getByRole("button", { name: "Got it" })).toBeInViewport();
});

test("Tab and Shift+Tab stay inside the guide, never reaching the page behind it", async ({ page }) => {
  await readMaths(page);
  const tour = page.getByTestId("tour");
  await tour.getByRole("button", { name: "Next" }).click();
  for (const key of ["Tab", "Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="tour"]')), key).toBe(true);
  }
});

test("with very large text, no word on the guide's buttons is split across lines", async ({ page }) => {
  await readMaths(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = "32px"));
  const tour = page.getByTestId("tour");
  await tour.getByRole("button", { name: "Next" }).click();
  const broken = await tour.getByRole("button").evaluateAll((buttons) =>
    buttons.flatMap((button) =>
      (button.textContent ?? "")
        .trim()
        .split(/\s+/)
        .filter((word) => {
          const node = [...button.querySelectorAll("*"), button].flatMap((el) => [...el.childNodes]).find((n) => n.nodeType === 3 && n.textContent?.includes(word));
          if (!node) return false;
          const range = document.createRange();
          const start = node.textContent!.indexOf(word);
          range.setStart(node, start);
          range.setEnd(node, start + word.length);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
        }),
    ),
  );
  expect(broken).toEqual([]);
});

test("closing the guide puts keyboard focus back on the page heading, not nowhere", async ({ page }) => {
  await readMaths(page);
  await expect(page.getByTestId("tour")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tour")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
