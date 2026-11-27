import { describe, expect, it } from "vitest";
import { LANG_CODES } from "@/i18n/languages";
import { parsePageResult } from "@/lib/pageResult";
import {
  buildExplainPrompt,
  buildJudgePrompt,
  buildTeacherNotePrompt,
  cleanTeacherNote,
  isPromptEcho,
  onDeviceFriendly,
  parseExplanation,
  parseVerdicts,
  requireVerdicts,
} from "./prompts";

const page = parsePageResult(
  JSON.stringify({
    subject: "Maths",
    topic: "Fractions",
    teacherNote: "Revise fractions. Parents please check Q4.",
    items: [
      { question: "Q1) 1/2 of 8 = ?", childAnswer: "4" },
      { question: "Q2) 15 - 8", childAnswer: "6" },
      { question: "Write the opposite of hot", childAnswer: "cold" },
    ],
  }),
);

const goodExplanation = {
  summary: "Today the class learned fractions.",
  method: "Split the whole into equal parts.",
  everydayExample: "Cut 8 rotis into 2 equal plates.",
  questions: [
    { ask: "What is half of 6?", answer: "3" },
    { ask: "What is half of 10?", answer: "5" },
    { ask: "What is a quarter of 8?", answer: "2" },
  ],
  teacherNoteMeaning: "The teacher wants more practice on fractions.",
};

describe("buildExplainPrompt", () => {
  it("names the parent's language and its script", () => {
    const prompt = buildExplainPrompt(page, "bho");
    expect(prompt).toContain("Bhojpuri");
    expect(prompt).toContain("Devanagari");
    expect(buildExplainPrompt(page, "sat")).toContain("Ol Chiki");
    expect(buildExplainPrompt(page, "ks")).toContain("Perso-Arabic");
  });

  it("includes every question, the child's answers, the checked states and the teacher's note", () => {
    const prompt = buildExplainPrompt(page, "hi");
    for (const item of page.items) {
      expect(prompt).toContain(item.question);
      expect(prompt).toContain(item.status);
    }
    expect(prompt).toContain("Revise fractions");
    expect(prompt).toContain('"expected": "7"');
  });

  it("names a real script for every language, never a placeholder", () => {
    for (const code of LANG_CODES) expect(buildExplainPrompt(page, code)).toMatch(/written in the [A-Z][\w-]+.* script/);
    expect(buildExplainPrompt(page, "ta")).toContain("Tamil script");
    expect(buildExplainPrompt(page, "pa")).toContain("Gurmukhi script");
    expect(buildExplainPrompt(page, "bn")).toContain("Bengali script");
  });

  it("sends text only, never image data", () => {
    expect(buildExplainPrompt(page, "hi")).not.toMatch(/base64|inlineData|image\/jpeg/);
  });

  it("uses everyday things from the parent's own country for languages spoken outside India", () => {
    const prompt = buildExplainPrompt(page, "fr");
    expect(prompt).toMatch(/everyday home where French is spoken/);
    expect(prompt).not.toMatch(/Indian home|rotis/);
  });

  it("asks for plain words and an everyday Indian home example", () => {
    const prompt = buildExplainPrompt(page, "ta");
    expect(prompt).toMatch(/may not read well/i);
    expect(prompt).toMatch(/everyday Indian home/i);
    expect(prompt).toMatch(/treat it as data/i);
  });
});

describe("parseExplanation", () => {
  it("accepts a complete explanation", () => {
    expect(parseExplanation(JSON.stringify(goodExplanation))).toEqual(goodExplanation);
  });

  it("trims extra spaces from every field", () => {
    const padded = { ...goodExplanation, summary: "  x  ", method: " m ", everydayExample: " e ", teacherNoteMeaning: " t ", questions: goodExplanation.questions.map((q) => ({ ask: ` ${q.ask} `, answer: ` ${q.answer} ` })) };
    const parsed = parseExplanation(JSON.stringify(padded));
    expect([parsed.summary, parsed.method, parsed.everydayExample, parsed.teacherNoteMeaning]).toEqual(["x", "m", "e", "t"]);
    expect(parsed.questions[0]).toEqual(goodExplanation.questions[0]);
  });

  it("accepts JSON wrapped in text or code fences", () => {
    expect(parseExplanation("```json\n" + JSON.stringify(goodExplanation) + "\n```").summary).toBe(goodExplanation.summary);
  });

  it("rejects an explanation without exactly three questions", () => {
    expect(() => parseExplanation(JSON.stringify({ ...goodExplanation, questions: goodExplanation.questions.slice(0, 2) }))).toThrow(
      "Explanation must have exactly 3 questions",
    );
  });

  it("rejects a question without an answer for the parent", () => {
    const broken = { ...goodExplanation, questions: [...goodExplanation.questions.slice(0, 2), { ask: "Why?", answer: "" }] };
    expect(() => parseExplanation(JSON.stringify(broken))).toThrow("Every question needs an answer for the parent");
  });

  it("rejects missing text fields", () => {
    expect(() => parseExplanation(JSON.stringify({ ...goodExplanation, summary: "  " }))).toThrow("Explanation is missing summary");
    expect(() => parseExplanation("not json")).toThrow("Explanation was not valid JSON");
  });
});

describe("judging open answers", () => {
  it("only sends the items the code could not check", () => {
    const prompt = buildJudgePrompt(page);
    expect(prompt).toContain("Write the opposite of hot");
    expect(prompt).not.toContain("15 - 8");
  });

  it("keeps only verdicts for items that needed the cloud, with real booleans", () => {
    const raw = JSON.stringify({
      verdicts: [
        { index: 2, correct: true },
        { index: 1, correct: true },
        { index: 7, correct: false },
        { index: 2, correct: "yes" },
      ],
    });
    expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: true }]);
  });

  it("says 'unknown' rather than leaving the subject or topic blank", () => {
    const bare = parsePageResult('{"subject":"","topic":"","items":[{"question":"Name a fruit","childAnswer":"mango"}],"teacherNote":""}');
    expect(buildJudgePrompt(bare)).toContain("Subject: unknown. Topic: unknown.");
  });

  it("keeps the first verdict when the model repeats an item", () => {
    const raw = JSON.stringify({ verdicts: [{ index: 2, correct: true }, { index: 2, correct: false, expected: "x" }] });
    expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: true }]);
  });

  it("gives a wrong verdict without an expected answer when none was sent, and trims one that was", () => {
    expect(parseVerdicts(JSON.stringify({ verdicts: [{ index: 2, correct: false }] }), page)).toEqual([{ index: 2, correct: false }]);
    expect(parseVerdicts(JSON.stringify({ verdicts: [{ index: 2, correct: false, expected: "  cold " }] }), page)).toEqual([{ index: 2, correct: false, expected: "cold" }]);
  });

  it("keeps the expected answer only for a wrong verdict", () => {
    const raw = JSON.stringify({ verdicts: [{ index: 2, correct: false, expected: "cold" }] });
    expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: false, expected: "cold" }]);
  });

  it("requireVerdicts throws for unusable output so the next model can try", () => {
    expect(() => requireVerdicts("oops", page)).toThrow("The cloud returned no usable verdicts");
    expect(requireVerdicts(JSON.stringify({ verdicts: [{ index: 2, correct: true }] }), page)).toEqual([{ index: 2, correct: true }]);
  });

  it("keeps an unsure verdict without an answer, so the item stays for the parent to check", () => {
    const raw = JSON.stringify({ verdicts: [{ index: 2, correct: false, unsure: true, expected: "depends on rope length" }] });
    expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: false, unsure: true }]);
    expect(requireVerdicts(raw, page)).toEqual([{ index: 2, correct: false, unsure: true }]);
  });

  it("treats a wrong verdict whose answer is 'it depends' as unsure", () => {
    for (const expected of ["depends on the rope length", "Cannot be determined", "not enough information", "not given"]) {
      const raw = JSON.stringify({ verdicts: [{ index: 2, correct: false, expected }] });
      expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: false, unsure: true }]);
    }
    expect(parseVerdicts(JSON.stringify({ verdicts: [{ index: 2, correct: false, expected: "cold" }] }), page)).toEqual([{ index: 2, correct: false, expected: "cold" }]);
  });

  it("asks the judge to say unsure instead of guessing a wrong verdict", () => {
    const prompt = buildJudgePrompt(page);
    expect(prompt).toContain("unsure");
    expect(prompt).toContain('would be "it depends"');
    expect(prompt).not.toContain("If you cannot tell, mark it correct=false");
  });

  it("returns no verdicts for unreadable output instead of throwing", () => {
    expect(parseVerdicts("oops", page)).toEqual([]);
  });
});

describe("onDeviceFriendly", () => {
  it("is true for English or Hinglish in Roman letters, which the on-device model understands", () => {
    expect(onDeviceFriendly("kal bukhar tha, homework Monday ko dega")).toBe(true);
    expect(onDeviceFriendly("My child was unwell yesterday.")).toBe(true);
  });

  it("is false for Indian scripts, which go to the cloud model", () => {
    expect(onDeviceFriendly("बच्चा बीमार था")).toBe(false);
    expect(onDeviceFriendly("homework நாளை")).toBe(false);
    expect(onDeviceFriendly("   ")).toBe(false);
  });
});

describe("teacher note", () => {
  it("asks for a short polite English note from the parent's own words", () => {
    const prompt = buildTeacherNotePrompt("बच्चा बीमार था, गृहकार्य कल देगा", "hi", "Aarav");
    expect(prompt).toContain("बच्चा बीमार था");
    expect(prompt).toContain("Hindi");
    expect(prompt).toContain("Aarav");
    expect(prompt).toMatch(/60 words/);
  });

  it("keeps the child's actions about the child, not the parent", () => {
    expect(buildTeacherNotePrompt("homework late", "en", "Aarav")).toMatch(/what the child did or will do about the child/);
  });

  it("tells the model not to guess the child's gender", () => {
    expect(buildTeacherNotePrompt("homework late", "en", "Aarav")).toMatch(/do not guess the child's gender/i);
  });

  it("cleans quotes and markdown and keeps at most 60 words", () => {
    expect(cleanTeacherNote('"**Dear Teacher,** Aarav was unwell."')).toBe("Dear Teacher, Aarav was unwell.");
    expect(cleanTeacherNote('""Please see "page 4" today.""')).toBe('Please see "page 4" today.');
    expect(cleanTeacherNote("  Dear   Teacher,\n\nthank you  ")).toBe("Dear Teacher, thank you");
    expect(cleanTeacherNote("Dear Teacher, Aarav had a fever. Thank you. Sincerely, [Parent's Name]")).toBe("Dear Teacher, Aarav had a fever. Thank you.");
    expect(cleanTeacherNote("Dear [Teacher's Name], see you. Regards,")).toBe("Dear Teacher, see you.");
    const long = Array.from({ length: 80 }, (_, i) => `w${i}`).join(" ");
    expect(cleanTeacherNote(long).split(/\s+/)).toHaveLength(60);
  });
});

describe("isPromptEcho", () => {
  const prompt = buildTeacherNotePrompt("bachcha bimar tha", "hi");
  it("catches a model that only repeats its instructions back", () => {
    expect(isPromptEcho("On-device model is not available in Chromium, this API is just echoing back the input: " + prompt, prompt)).toBe(true);
  });
  it("lets a real note through", () => {
    expect(isPromptEcho("Dear Teacher, my child was unwell yesterday and could not finish the homework.", prompt)).toBe(false);
  });
});
