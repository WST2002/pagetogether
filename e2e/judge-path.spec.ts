import { expect, test, type Page } from "@playwright/test";

// Playwright's Chromium has no on-device model, like most judges' laptops and phones:
// these tests walk the consent → cloud path with the real Firebase AI Logic backend.

async function startInEnglish(page: Page) {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
}

async function readSample(page: Page, sample: string) {
  await page.locator(`[data-sample="${sample}"]`).click();
  await expect(page.getByRole("dialog")).toContainText("the photo will be sent once and not saved");
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
}

test("a parent reads, fixes, understands and acts on a maths page", async ({ page }) => {
  await startInEnglish(page);
  await readSample(page, "maths-fractions");

  const items = page.getByTestId("item");
  expect(await items.count()).toBeGreaterThanOrEqual(5);
  await expect(page.getByTestId("source-badge").first()).toHaveAttribute("data-source", "cloud");
  await expect(page.getByTestId("privacy-meter")).toContainText("Photo: sent once to the cloud, not saved");

  const subtraction = items.filter({ hasText: "15 - 8" });
  await expect(subtraction).toHaveAttribute("data-status", "needs-attention");
  await expect(subtraction).toContainText("Right answer: 7");
  await subtraction.getByRole("button", { name: "Fix what we read" }).click();
  await subtraction.getByLabel("Child's answer").fill("7");
  await subtraction.getByRole("button", { name: "Save" }).click();
  await expect(items.filter({ hasText: "15 - 8" })).toHaveAttribute("data-status", "correct");
  await expect(page.getByText("You corrected this")).toBeVisible();

  await page.getByRole("button", { name: /Explain this to me/ }).click();
  await expect(page.getByTestId("object-story")).toHaveAttribute("data-kind", "fraction");
  const explanation = page.getByTestId("explanation");
  await expect(explanation).toBeVisible({ timeout: 90_000 });
  await expect(explanation.getByRole("heading")).toHaveCount(4);
  await expect(page.getByTestId("privacy-meter")).toContainText("letters of text");
  // Another language for the explanation turns the rotis-and-plates story into that language too.
  await page.locator('[data-lang-chip="hi"]').click();
  await expect(page.getByTestId("object-story")).toContainText("कुल रोटियाँ");
  await expect(page.getByTestId("object-story")).not.toContainText("Rotis in all");

  await page.getByRole("button", { name: "Back" }).first().click();
  await page.getByRole("button", { name: /Ask my child/ }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId("ask-question")).toBeVisible();
    await page.getByRole("button", { name: "Show answer" }).click();
    await page.getByRole("button", { name: /Got it right/ }).click();
  }
  await expect(page.getByTestId("ask-done")).toHaveText("You marked 3 of 3 answers right.");

  await page.getByRole("button", { name: "Back" }).last().click();
  await page.getByRole("button", { name: /Write to the teacher/ }).click();
  await page.getByRole("textbox").first().fill("बच्चा कल बीमार था, गृहकार्य सोमवार को देगा");
  await page.getByRole("button", { name: "Make the note" }).click();
  const note = page.getByTestId("teacher-note");
  await expect(note).toBeVisible({ timeout: 60_000 });
  await expect(note).toContainText(/Monday/i);
  await expect(note).not.toContainText(/\b(he|she)\b/i);
});

test("online, a Roman-letter note is written in the cloud and the badge says so", async ({ page }) => {
  await startInEnglish(page);
  await readSample(page, "maths-fractions");
  await page.getByRole("button", { name: /Write to the teacher/ }).click();
  await page.getByRole("textbox").first().fill("kal bukhar tha, homework monday ko dega");
  await page.getByRole("button", { name: "Make the note" }).click();
  await expect(page.getByTestId("teacher-note")).toContainText(/Monday/i, { timeout: 90_000 });
  await expect(page.getByTestId("source-badge").last()).toHaveText(/Note written in the cloud/);
});

test("open answers on an English page are checked in the cloud only when the parent asks", async ({ page }) => {
  await startInEnglish(page);
  await readSample(page, "english-words");
  const items = page.getByTestId("item");
  await expect(items.first()).toHaveAttribute("data-status", "please-check");
  await page.getByRole("button", { name: "Check the other answers" }).click();
  await expect(items.filter({ hasText: /up/ })).toHaveAttribute("data-status", "needs-attention", { timeout: 60_000 });
  await expect(items.filter({ hasText: /hot/ })).toHaveAttribute("data-status", "correct");
});

test("saying no to the cloud sends nothing and goes back home", async ({ page }) => {
  const aiCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("firebasevertexai") || request.url().includes("generativelanguage")) aiCalls.push(request.url());
  });
  await startInEnglish(page);
  await page.locator('[data-sample="maths-fractions"]').click();
  await expect(page.getByRole("button", { name: "Set up reading on this device instead" })).toBeVisible();
  await page.getByRole("button", { name: "No, don't send it" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
  expect(aiCalls).toEqual([]);
});

test("offline after reading: the page stays, the explanation says it needs the internet", async ({ page, context }) => {
  await startInEnglish(page);
  await readSample(page, "maths-fractions");
  await context.setOffline(true);
  await page.getByRole("button", { name: /Explain this to me/ }).click();
  await expect(page.getByText(/^You are offline/)).toBeVisible();
  await expect(page.getByTestId("object-story")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("explanation")).toBeVisible({ timeout: 90_000 });
});

test("offline before reading: a sample page says it needs the internet, Home goes back", async ({ page, context }) => {
  await startInEnglish(page);
  await context.setOffline(true);
  await page.locator('[data-sample="maths-fractions"]').click();
  await expect(page.getByText(/^You are offline/)).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Tonight's page" })).toBeVisible();
});

test("Urdu turns the whole app right-to-left and Hindi shows Hindi text", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-lang="ur"]').click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator('[data-lang="hi"]').click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi-IN");
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(/\p{Script=Devanagari}/u);
});

test("the consent sheet can lead to setting up on-device reading instead", async ({ page }) => {
  await startInEnglish(page);
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Set up reading on this device instead" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByTestId("setup-device")).toBeVisible();
});

test("settings: language, mode and delete everything", async ({ page }) => {
  await startInEnglish(page);
  await page.getByRole("button", { name: "Settings" }).click();
  // Playwright's Chrome reports the on-device model as downloadable, not ready: reading must still ask first.
  await expect(page.getByTestId("nano-status")).not.toHaveText("This phone can read pages by itself.");
  await expect(page.getByTestId("setup-device")).toHaveText("Set up reading on this device (one-time download)");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByRole("status")).toHaveText("Everything is deleted.");
});

test("a parent who reads Arabic gets the whole app right-to-left and the lesson in Arabic", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-lang="ar"]').click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator("main button").last().click();
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.locator('[role="dialog"] button').first().click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
  await page.locator("[data-action=explain]").click();
  const explanation = page.getByTestId("explanation");
  await expect(explanation).toBeVisible({ timeout: 90_000 });
  await expect(explanation.locator("p").first()).toContainText(/\p{Script=Arabic}/u);
  await expect(explanation).not.toContainText(/rotis?\b|₹/i);
});
