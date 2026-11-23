import { expect, test, type Locator, type Page } from "@playwright/test";

// Choosing an option must not move or resize anything on the screen.
async function boxes(page: Page, items: Locator) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  return items.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x + scrollX), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)]; }));
}

async function expectStill(page: Page, items: Locator, choose: () => Promise<void>) {
  const before = await boxes(page, items);
  await choose();
  expect(await boxes(page, items)).toEqual(before);
}

test("picking a language does not shift the language list", async ({ page }) => {
  await page.goto("/");
  const chips = page.locator("[data-lang]");
  await chips.first().waitFor();
  await expectStill(page, chips, () => chips.nth(5).click());
  await expectStill(page, chips, () => chips.nth(26).click());
});

test("changing settings does not shift the settings screen", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  const controls = page.locator("main button, main input, main select");
  await expectStill(page, controls, () => page.getByRole("button", { name: "Slow" }).click());
  await expectStill(page, controls, () => page.getByRole("button", { name: "Normal" }).click());
  await expectStill(page, controls, () => page.getByText("In the cloud (asks every time)").click());
});
