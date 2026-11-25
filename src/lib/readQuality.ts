import type { PageItem, PageResult } from "./pageResult";

// Tested on real handwritten pages (25 Nov 2026): the on-device model often breaks a page into scraps of working
// or invents text for Indian-script pages. Such a read must not be shown as the page.

const WORD = /\p{L}{2,}/gu;
const WORKING = /[\p{N}=+\-–—×÷/()*]/u;
const DANGLING = /^\s*[-–—+=x×÷]|[-–—+=×÷]\s*$|---/u;
const squash = (text: string) => text.toLowerCase().replace(/\s+/g, "");

// A scrap is a short bit of working the model listed as its own question: "804 m" twice, "x 30", "80484 -8 ---",
// a line copied into its own answer, or a line that is part of another item.
function scraps(items: PageItem[]): number {
  return items.filter((item, i) => {
    if (item.source === "code") return false;
    const question = squash(item.question);
    if ((item.question.match(WORD) ?? []).length >= 2 || !WORKING.test(item.question)) return false;
    if (DANGLING.test(item.question) || question === squash(item.childAnswer)) return true;
    return items.some(
      (other, j) => j !== i && (squash(other.question) === question || (question.length >= 3 && squash(other.childAnswer + other.question).includes(question))),
    );
  }).length;
}

// Mostly non-Latin letters (Greek maths letters such as π do not count).
function mostlyNotLatin(text: string): boolean {
  const letters = (text.match(/\p{L}/gu) ?? []).filter((letter) => !/\p{Script=Greek}/u.test(letter));
  const other = letters.filter((letter) => !/\p{Script=Latin}/u.test(letter)).length;
  return other > 0 && other / letters.length > 0.3;
}

export function looksUnreliable(page: PageResult): boolean {
  const count = scraps(page.items);
  if (count >= 2 && count / page.items.length >= 0.3) return true;
  return mostlyNotLatin(page.items.map((item) => item.question + " " + item.childAnswer).join(" "));
}
