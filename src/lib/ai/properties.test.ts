import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LANG_CODES } from "@/i18n/languages";
import { progressFromPage, weekSummary } from "@/lib/cloudData";
import { parsePageResult } from "@/lib/pageResult";
import { splitForSpeech } from "@/lib/speak";
import { buildExplainPrompt, buildJudgePrompt, cleanTeacherNote, parseExplanation, parseVerdicts } from "./prompts";
import { readRoute } from "./readPage";
import { AiError, withFallback } from "./resilience";

const anyPage = fc
  .array(fc.record({ question: fc.string({ maxLength: 30 }), childAnswer: fc.string({ maxLength: 10 }) }), { maxLength: 8 })
  .chain((items) =>
    fc.record({ subject: fc.string({ maxLength: 20 }), topic: fc.string({ maxLength: 20 }), teacherNote: fc.string({ maxLength: 40 }) }).map((meta) =>
      parsePageResult(JSON.stringify({ ...meta, items })),
    ),
  );

describe("privacy properties", () => {
  it("never routes the photo to the cloud without consent, whatever the device or setting", () => {
    fc.assert(
      fc.property(fc.constantFrom("available", "downloadable", "downloading", "unavailable"), fc.constantFrom("on-device", "cloud"), (status, mode) => {
        expect(readRoute(status as never, false, mode as never)).not.toBe("cloud");
      }),
    );
  });

  it("never puts image data into a cloud text prompt", () => {
    fc.assert(
      fc.property(anyPage, fc.constantFrom(...LANG_CODES), (page, lang) => {
        expect(buildExplainPrompt(page, lang)).not.toMatch(/base64|inlineData|data:image/);
        expect(buildJudgePrompt(page)).not.toMatch(/base64|inlineData|data:image/);
      }),
      { numRuns: 500 },
    );
  });

  it("never calls the cloud while offline", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.string(), { minLength: 1, maxLength: 4 }), async (models) => {
        let called = false;
        const error = await withFallback(models, () => ((called = true), Promise.resolve(1)), { isOnline: () => false }).catch((e) => e);
        expect(called).toBe(false);
        expect(error).toBeInstanceOf(AiError);
      }),
      { numRuns: 200 },
    );
  });
});

describe("parser robustness", () => {
  it("parseExplanation either returns a complete explanation or throws one of its named errors", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.jsonValue().map((v) => JSON.stringify(v))), (raw) => {
        try {
          const e = parseExplanation(raw);
          expect(e.questions).toHaveLength(3);
          expect([e.summary, e.method, e.everydayExample, e.teacherNoteMeaning].every((s) => s.trim().length > 0)).toBe(true);
        } catch (error) {
          expect((error as Error).message).toMatch(/^(Explanation was not valid JSON|Explanation is missing|Explanation must have exactly 3 questions|Every question needs an answer)/);
        }
      }),
      { numRuns: 2000 },
    );
  });

  it("parseVerdicts never throws and only returns items the cloud was asked about", () => {
    fc.assert(
      fc.property(anyPage, fc.oneof(fc.string(), fc.json()), (page, raw) => {
        const verdicts = parseVerdicts(raw, page);
        verdicts.forEach((v) => expect(page.needsCloud).toContain(v.index));
        expect(new Set(verdicts.map((v) => v.index)).size).toBe(verdicts.length);
      }),
      { numRuns: 1000 },
    );
  });

  it("cleanTeacherNote keeps at most 60 words and no markdown symbols", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 800 }), (raw) => {
        const note = cleanTeacherNote(raw);
        expect(note.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(60);
        expect(note).not.toMatch(/[*_`#]/);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("speech splitting", () => {
  it("never loses words and never makes a piece longer than 180 characters", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(fc.string({ minLength: 1, maxLength: 12 }).filter((w) => !/\s/.test(w)), fc.constantFrom("।", ".", "?", "!", ",")), { maxLength: 120 }), (tokens) => {
        const text = tokens.join(" ");
        const parts = splitForSpeech(text);
        parts.forEach((p) => expect(p.length).toBeLessThanOrEqual(180));
        const squash = (value: string) => value.replace(/[,\s]+/g, "");
        expect(squash(parts.join(" "))).toBe(squash(text));
      }),
      { numRuns: 1000 },
    );
  });
});

describe("progress properties", () => {
  it("counts never exceed the checked items, and every topic is either strong or weak, never both", () => {
    fc.assert(
      fc.property(fc.array(anyPage, { maxLength: 6 }), (pages) => {
        const entries = pages.flatMap((page) => {
          const p = progressFromPage(page, 1000);
          if (p) expect(p.correct).toBeLessThanOrEqual(p.total);
          return p ? [p] : [];
        });
        const { strong, weak } = weekSummary(entries, 2000);
        expect(strong.filter((t) => weak.includes(t))).toEqual([]);
      }),
      { numRuns: 500 },
    );
  });
});
