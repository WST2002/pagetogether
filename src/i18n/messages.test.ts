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

describe("loadMessages and t", () => {
  it("loads a language on demand and fills numbers into placeholders", async () => {
    const { loadMessages, t } = await import("./messages");
    expect(t("hi", "result.counts", { correct: 3, wrong: 1, check: 0 })).toBe("3 right · 1 need attention · 0 not checked yet");
    await loadMessages("hi");
    expect(t("hi", "result.counts", { correct: 3, wrong: 1, check: 0 })).toMatch(/^3 सही/);
  });
});
