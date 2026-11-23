import { expect, test, type Page } from "@playwright/test";

// With a mouse, everything clickable must show the hand cursor and react on hover; every screen past home must have Back.
test.skip(({ isMobile }) => isMobile, "hover and cursor are mouse behaviour");

const CLICKABLE = "main button:visible, main a[href]:visible, main select:visible, main label:has(input[type=radio]):visible";

async function audit(page: Page, screen: string) {
  const els = page.locator(CLICKABLE);
  const problems: string[] = [];
  for (let i = 0; i < (await els.count()); i++) {
    const el = els.nth(i);
    if ((await el.isDisabled().catch(() => false)) || (await el.getAttribute("aria-checked")) === "true" || (await el.getAttribute("aria-pressed")) === "true") continue;
    const name = ((await el.getAttribute("aria-label")) ?? (await el.innerText())).replace(/\s+/g, " ").slice(0, 40);
    const cursor = await el.evaluate((e) => getComputedStyle(e).cursor);
    if (cursor !== "pointer") problems.push(`${screen}: "${name}" has cursor ${cursor}`);
    const look = () =>
      el.evaluate((e) => {
        const s = getComputedStyle(e);
        return [s.backgroundColor, s.boxShadow, s.transform, s.color, s.borderColor, s.textDecorationColor, s.opacity].join("|");
      });
    await el.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(80);
    const before = await look();
    await el.hover();
    await page.waitForTimeout(300);
    if ((await look()) === before) problems.push(`${screen}: "${name}" does not change on hover`);
  }
  return problems;
}

async function readSample(page: Page) {
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
}

test("every clickable thing shows the hand cursor and reacts on hover, on every screen", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  await page.locator("[data-lang]").first().waitFor();
  expect.soft(await audit(page, "welcome"), "welcome").toEqual([]);
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  expect.soft(await audit(page, "home"), "home").toEqual([]);
  await page.getByRole("button", { name: "Settings" }).click();
  expect.soft(await audit(page, "settings"), "settings").toEqual([]);
  await page.getByRole("button", { name: "Back" }).click();
  await readSample(page);
  expect.soft(await audit(page, "result"), "result").toEqual([]);
  await page.getByRole("button", { name: /Explain this to me/ }).click();
  // The cloud may answer or say it is busy; either way every button on the screen is checked.
  await expect(page.getByTestId("explanation").or(page.getByRole("button", { name: "Try again" }))).toBeVisible({ timeout: 90_000 });
  expect.soft(await audit(page, "explain"), "explain").toEqual([]);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /Write to the teacher/ }).click();
  expect.soft(await audit(page, "teacher"), "teacher").toEqual([]);
});

test("Back is on every screen past home and always lands inside the app", async ({ page }) => {
  test.setTimeout(240_000);
  const home = page.getByRole("heading", { name: "Tonight's page" });
  const back = page.getByRole("button", { name: "Back" });
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(home).toBeVisible();

  await page.getByRole("button", { name: "Language" }).click();
  await back.click();
  await expect(home).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  await back.click();
  await expect(home).toBeVisible();

  await readSample(page);
  await page.getByRole("button", { name: /Explain this to me/ }).click();
  await back.click();
  await expect(page.getByTestId("item").first()).toBeVisible();
  await page.getByRole("button", { name: /Write to the teacher/ }).click();
  await back.click();
  await expect(page.getByTestId("item").first()).toBeVisible();
  await back.click();
  await expect(home).toBeVisible();

  // A reload starts again at home, inside the app, never on a blank screen.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.reload();
  await expect(home).toBeVisible();
});
