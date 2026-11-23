import { expect, test, type Locator, type Page } from "@playwright/test";

// Choosing an option must not move what is under the finger.
async function onScreen(page: Page, items: Locator) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  return items.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    }),
  );
}

async function expectStill(page: Page, items: Locator, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const before = await onScreen(page, items);
  await target.click();
  const after = await onScreen(page, items);
  // Scrolling works in whole pixels, so allow 1 px of rounding.
  const moved = Math.max(...after.flatMap((box, i) => box.map((v, j) => Math.abs(v - before[i][j]))));
  expect(moved, `moved after choosing ${await target.textContent()}`).toBeLessThanOrEqual(1);
}

test("picking a language keeps the language list under the finger, in every language", async ({ page }) => {
  await page.goto("/");
  const chips = page.locator("[data-lang]");
  await chips.first().waitFor();
  const codes = await chips.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.lang ?? ""));
  for (const code of [...codes.slice(1), "ta", "en", "ml", "fr", "en"]) {
    await expectStill(page, chips, page.locator(`[data-lang="${code}"]`));
  }
});

test("changing settings does not shift the settings screen", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  const controls = page.locator("main button, main input, main select");
  await expectStill(page, controls, page.getByRole("button", { name: "Slow" }));
  await expectStill(page, controls, page.getByRole("button", { name: "Normal" }));
  await expectStill(page, controls, page.getByText("In the cloud (asks every time)"));
});
