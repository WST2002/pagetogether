import type { PageItem, PageResult } from "./pageResult";

// Tested on real handwritten pages (25 Nov 2026): the on-device model often breaks a page into scraps of working,
// invents text for Indian-script pages, or reads a blank page as letters. Such a read must not be shown as the page.

const WORD = /\p{L}{2,}/gu;
const WORKING = /[\p{N}=+\-–—×÷/()*]/u;

// A scrap: no check was possible, the question has fewer than two words, and it holds digits or signs (e.g. "804 m", "x 30").
function isScrap(item: PageItem): boolean {
  if (item.source === "code") return false;
  return (item.question.match(WORD) ?? []).length < 2 && WORKING.test(item.question);
}

function repeatsWord(text: string): boolean {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().match(WORD) ?? []) counts.set(word, (counts.get(word) ?? 0) + 1);
  return [...counts.values()].some((count) => count >= 4);
}

const notLatin = (text: string) => (text.match(/\p{L}/gu) ?? []).some((letter) => !/\p{Script=Latin}/u.test(letter));

export function looksUnreliable(page: PageResult): boolean {
  const scraps = page.items.filter(isScrap).length;
  if (scraps >= 2 && scraps / page.items.length >= 0.4) return true;
  return page.items.some((item) => notLatin(item.question + item.childAnswer) || repeatsWord(item.question) || repeatsWord(item.childAnswer));
}
