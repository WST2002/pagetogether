import { expect, test } from "@playwright/test";

// Saved pages are put straight into the browser's storage, so no AI request is needed.
const pages = Array.from({ length: 6 }, (_, i) => ({
  id: `p${i}`,
  createdAt: Date.now() - (i + 1) * 3_600_000,
  source: "cloud",
  explanations: {},
  page: {
    subject: "Maths",
    topic: `Topic ${i + 1}`,
    teacherNote: "",
    homeworkDue: "",
    needsCloud: [],
    items: [
      { question: "12 + 7", childAnswer: "19", status: "correct", source: "code" },
      { question: "15 - 8", childAnswer: "6", status: "needs-attention", source: "code", expected: "7" },
    ],
  },
}));

test("a new screen opens at the top, and Back returns to the same place on the list", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(
    (saved) =>
      new Promise<void>((ok) => {
        const open = indexedDB.open("keyval-store");
        open.onupgradeneeded = () => open.result.createObjectStore("keyval");
        open.onsuccess = () => {
          const tx = open.result.transaction("keyval", "readwrite");
          tx.objectStore("keyval").put(saved, "pages");
          tx.objectStore("keyval").put({ lang: "en", chosenLanguage: true, readMode: "cloud", voiceRate: 0.9 }, "settings");
          tx.oncomplete = () => ok();
        };
      }),
    pages,
  );
  await page.reload();

  const last = page.getByRole("button", { name: /Topic 6/ });
  await last.scrollIntoViewIfNeeded();
  const listScroll = await page.evaluate(() => window.scrollY);
  expect(listScroll).toBeGreaterThan(100);

  await last.click();
  await expect(page.getByRole("heading", { level: 1, name: /Topic 6/ })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.getByRole("button", { name: "Back" }).click();
  await expect(last).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(listScroll - 40);
});
