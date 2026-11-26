import { expect, test, type Page } from "@playwright/test";

// A stand-in speech engine that keeps talking until it is cancelled, so a test can see what is still speaking.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const voices = ["en-US", "hi-IN"].map((lang) => ({ name: "v-" + lang, lang, localService: true, default: lang === "en-US", voiceURI: "v-" + lang }));
    let current: { text: string; onerror?: (event: { error: string }) => void } | null = null;
    const w = window as unknown as { __speaking: string | null };
    w.__speaking = null;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => voices,
        speak(utterance: { text: string }) {
          current = utterance;
          w.__speaking = utterance.text;
        },
        cancel() {
          const stopped = current;
          current = null;
          w.__speaking = null;
          stopped?.onerror?.({ error: "canceled" });
        },
        addEventListener() {},
        removeEventListener() {},
      },
    });
    (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      constructor(public text: string) {}
    };
  });
});

const speaking = (page: Page) => page.evaluate(() => (window as unknown as { __speaking: string | null }).__speaking);

async function readMaths(page: Page) {
  await page.goto("/");
  await page.locator('[data-lang="en"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('[data-sample="maths-fractions"]').click();
  await page.getByRole("button", { name: "Yes, read it in the cloud" }).click();
  await expect(page.getByTestId("item").first()).toBeVisible({ timeout: 90_000 });
}

test("the next question stops the last question's voice", async ({ page }) => {
  await readMaths(page);
  await page.getByRole("button", { name: "Ask my child" }).click();
  await expect(page.getByTestId("ask-question")).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Listen" }).click();
  const first = await speaking(page);
  expect(first).toBeTruthy();

  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Got it right" }).click();
  const next = page.getByRole("button", { name: "Next question" });
  if (await next.count()) await next.click();
  await expect(page.getByText("Question 2 of 3")).toBeVisible();
  expect(await speaking(page)).not.toBe(first);
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
});

test("choosing another language stops the explanation's voice", async ({ page }) => {
  await readMaths(page);
  await page.getByRole("button", { name: /Explain this to me/ }).click();
  const explanation = page.getByTestId("explanation");
  await expect(explanation).toBeVisible({ timeout: 90_000 });
  await explanation.getByRole("button", { name: "Listen" }).first().click();
  const english = await speaking(page);
  expect(english).toBeTruthy();

  await page.locator('[data-lang-chip="hi"]').click();
  await expect.poll(() => speaking(page)).not.toBe(english);
  await expect(explanation).toContainText(/[ऀ-ॿ]/, { timeout: 90_000 });
  await expect(explanation.getByRole("button", { name: "Stop" })).toHaveCount(0);
});
