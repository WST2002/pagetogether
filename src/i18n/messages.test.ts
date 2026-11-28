import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LANG_CODES } from "./languages";
import en from "./messages/en.json";

const dir = join(__dirname, "messages");
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe("message files", () => {
  it("has one file per language", () => {
    expect(readdirSync(dir).map((f) => f.replace(".json", "")).sort()).toEqual([...LANG_CODES].sort());
  });

  for (const code of LANG_CODES) {
    it(`${code}: same keys as English, same placeholders, nothing blank`, () => {
      const messages = JSON.parse(readFileSync(join(dir, `${code}.json`), "utf8")) as Record<string, string>;
      expect(Object.keys(messages).sort()).toEqual(Object.keys(en).sort());
      for (const [key, english] of Object.entries(en)) {
        expect(messages[key].trim(), `${code} ${key}`).not.toBe("");
        expect(placeholders(messages[key]), `${code} ${key}`).toEqual(placeholders(english));
      }
      expect(messages["app.name"]).toBe("PageTogether");
    });
  }
});

// The writing system each language is shown in. A letter from any other script is a broken word for the parent.
const SCRIPT: Record<string, string> = {
  en: "Latin", fr: "Latin", pt: "Latin", es: "Latin", so: "Latin", ha: "Latin", ht: "Latin",
  hi: "Devanagari", bho: "Devanagari", brx: "Devanagari", doi: "Devanagari", kok: "Devanagari", mai: "Devanagari", mr: "Devanagari", ne: "Devanagari", sa: "Devanagari",
  bn: "Bengali", as: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Gurmukhi", or: "Oriya",
  mni: "Meetei_Mayek", sat: "Ol_Chiki", am: "Ethiopic", ks: "Arabic", sd: "Arabic", ur: "Arabic", ar: "Arabic", ps: "Arabic", prs: "Arabic",
};
// Product names, and a short English word in brackets after a local word (a gloss, e.g. "मेघे (Cloud)"), may stay in Latin letters.
const ALLOWED_LATIN = /PageTogether|WhatsApp|Gemini|Nano|Chrome|Google|Pagey|chrome:\/\/\S+|\([A-Za-z -]+\)/g;

describe("every message is written in its language's own script", () => {
  for (const code of LANG_CODES) {
    it(code, () => {
      const own = new RegExp(`[\\p{Script=${SCRIPT[code]}}\\p{Script=Common}\\p{Script=Inherited}]`, "u");
      const messages = JSON.parse(readFileSync(join(dir, `${code}.json`), "utf8")) as Record<string, string>;
      for (const [key, text] of Object.entries(messages)) {
        if (key === "app.name") continue;
        const letters = [...text.replace(/\{\w+\}/g, "").replace(ALLOWED_LATIN, "")].filter((ch) => /[\p{L}\p{M}]/u.test(ch));
        const foreign = letters.filter((ch) => !own.test(ch));
        expect(foreign.join(""), `${code} ${key}: ${text}`).toBe("");
      }
    });
  }
});

describe("loadMessages and t", () => {
  it("loads a language on demand and fills numbers into placeholders", async () => {
    const { loadMessages, t } = await import("./messages");
    expect(t("hi", "result.counts", { correct: 3, wrong: 1, check: 0 })).toBe("3 right · 1 need attention · 0 not checked yet");
    await loadMessages("hi");
    expect(t("hi", "result.counts", { correct: 3, wrong: 1, check: 0 })).toMatch(/^3 सही/);
  });
});

// Arabic speakers from every country read formal Arabic; dialect words (Egyptian here) look careless next to it.
describe("Arabic stays in one formal style", () => {
  it("has no Egyptian dialect words", () => {
    const messages = JSON.parse(readFileSync(join(dir, "ar.json"), "utf8")) as Record<string, string>;
    const dialect = /عاوز|لسه|(?:^|\s)اللي(?:\s|$)|دلوقتي|كده|عشان|مش |بيروح|هتروح|هنحفظ|تاني|قدرناش|ما يقدرش|يقدر |ما قدرش|اتحذف|اتفحص|اتقرت|اتكتبت|بيتفهم|حاجة|اعملها|الصفحة دي|لوحده|يقرا|تاخد|خلي /;
    for (const [key, text] of Object.entries(messages)) expect(text, `ar ${key}`).not.toMatch(dialect);
  });
});

// Words a machine translation once got wrong (metro for mango, tub or layer for plate, bridge for step); the home-object story must stay readable.
describe("right-to-left languages keep the right everyday words", () => {
  const wrong: Record<string, RegExp> = { prs: /مترو|تغارچه|پل های/, ps: /طبقې|مڼې|امبارونه|نامې|ازموخه/, sd: /نبڙا/, ks: /مٛأمٛر/ };
  for (const [code, words] of Object.entries(wrong)) {
    it(code, () => {
      const messages = JSON.parse(readFileSync(join(dir, `${code}.json`), "utf8")) as Record<string, string>;
      for (const [key, text] of Object.entries(messages)) expect(text, `${code} ${key}`).not.toMatch(words);
    });
  }
});
