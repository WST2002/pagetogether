import { expect, test, type Page } from "@playwright/test";

// These tests slow the AI down on purpose, so the parent can act while a request is still running.
const AI = /firebasevertexai\.googleapis\.com/;

async function slowAi(page: Page, ms: number) {
  await page.route(AI, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue().catch(() => undefined);
  });
}

async function start(page: Page) {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
}

async function readSample(page: Page, sample: string) {
  await page.locator(`[data-sample="${sample}"]`).click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
}

test("a correction made while the cloud is still checking is kept", async ({ page }) => {
  await start(page);
  await readSample(page, "english-words");
  await slowAi(page, 6000);
  await page.getByRole("button", { name: "Check the other answers" }).click();
  const up = page.getByTestId("item").filter({ hasText: "up" });
  await up.getByRole("button", { name: "Fix what we read" }).click();
  await up.getByLabel("Child's answer").fill("down");
  await up.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Check the other answers" })).toBeEnabled({ timeout: 90_000 });
  const fixed = page.getByTestId("item").filter({ hasText: "up" });
  await expect(fixed).toContainText("Your child wrote: down");
  await expect(fixed).toContainText("You corrected this");
  await expect(page.getByTestId("item").filter({ hasText: "hot" })).toHaveAttribute("data-status", "correct");
});

test("cancelling while the page is being read never brings that result back", async ({ page }) => {
  await start(page);
  await slowAi(page, 5000);
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
  await page.waitForTimeout(9000);
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
  await expect(page.getByTestId("item")).toHaveCount(0);
});

test("going back while reading also stops it", async ({ page }) => {
  await start(page);
  await slowAi(page, 5000);
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await page.goBack();
  await page.waitForTimeout(15000);
  await expect(page.getByTestId("item")).toHaveCount(0);
});

test("the consent sheet takes focus and closes with Escape, sending nothing", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => AI.test(r.url()) && calls.push(r.url()));
  await start(page);
  await page.locator('[data-sample="maths-fractions"]').click();
  await expect(page.getByRole("button", { name: "Yes, read it in the cloud" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
  expect(calls).toEqual([]);
});

test("saving an item without changing it keeps it exactly as it was", async ({ page }) => {
  await start(page);
  await readSample(page, "maths-fractions");
  const item = page.getByTestId("item").filter({ hasText: "15 - 8" });
  await item.getByRole("button", { name: "Fix what we read" }).click();
  await item.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("item").filter({ hasText: "15 - 8" })).toHaveAttribute("data-status", "needs-attention");
  await expect(page.getByText("You corrected this")).toHaveCount(0);
});

test("after a reload, going back never shows a blank screen", async ({ page }) => {
  await start(page);
  await readSample(page, "maths-fractions");
  await page.getByRole("button", { name: /Explain this to me/ }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
  await page.goBack();
  await expect(page.locator("main")).not.toBeEmpty();
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading").first()).toBeVisible();
});

test("deleting everything in one tab clears Earlier pages in another open tab", async ({ page, context }) => {
  await start(page);
  await readSample(page, "maths-fractions");
  await page.goto("/");
  const empty = page.getByText("Pages you check will appear here.");
  await expect(page.getByRole("heading", { name: "Earlier pages" })).toBeVisible();
  await expect(empty).toHaveCount(0);

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Settings" }).click();
  await other.getByRole("button", { name: "Delete everything" }).click();
  await other.getByRole("button", { name: "Yes, delete" }).click();
  await expect(other.getByText("Everything is deleted.")).toBeVisible();

  await expect(empty).toBeVisible();
});

test("a page still open in another tab is closed when everything is deleted, so a later save cannot bring it back", async ({ page, context }) => {
  await start(page);
  await readSample(page, "maths-fractions");

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Settings" }).click();
  await other.getByRole("button", { name: "Delete everything" }).click();
  await other.getByRole("button", { name: "Yes, delete" }).click();
  await expect(other.getByText("Everything is deleted.")).toBeVisible();

  // The first tab drops the deleted page and goes home, with nothing left to save.
  await expect(page.getByTestId("item")).toHaveCount(0);
  await expect(page.getByText("Pages you check will appear here.")).toBeVisible();
  await other.goto("/");
  await expect(other.getByText("Pages you check will appear here.")).toBeVisible();
});

test("the consent sheet and Settings say the same thing about reading on this device", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Settings" }).click();
  const status = (await page.getByTestId("nano-status").innerText()).trim();
  await page.getByRole("button", { name: "Back" }).click();
  await page.locator('[data-sample="maths-fractions"]').click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  if (/after a one-time download/.test(status)) {
    await expect(sheet).toContainText(status);
    await expect(sheet).not.toContainText("cannot read pages by itself");
  } else {
    await expect(sheet).toContainText("This device cannot read pages by itself.");
  }
});
