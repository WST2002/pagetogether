import { describe, expect, it } from "vitest";
import { parsePageResult } from "@/lib/pageResult";
import {
  buildExplainPrompt,
  buildJudgePrompt,
  buildTeacherNotePrompt,
  cleanTeacherNote,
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

  it("sends text only, never image data", () => {
    expect(buildExplainPrompt(page, "hi")).not.toMatch(/base64|inlineData|image\/jpeg/);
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

  it("keeps the expected answer only for a wrong verdict", () => {
    const raw = JSON.stringify({ verdicts: [{ index: 2, correct: false, expected: "cold" }] });
    expect(parseVerdicts(raw, page)).toEqual([{ index: 2, correct: false, expected: "cold" }]);
  });

  it("requireVerdicts throws for unusable output so the next model can try", () => {
    expect(() => requireVerdicts("oops", page)).toThrow("The cloud returned no usable verdicts");
    expect(requireVerdicts(JSON.stringify({ verdicts: [{ index: 2, correct: true }] }), page)).toEqual([{ index: 2, correct: true }]);
  });

  it("returns no verdicts for unreadable output instead of throwing", () => {
    expect(parseVerdicts("oops", page)).toEqual([]);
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

  it("tells the model not to guess the child's gender", () => {
    expect(buildTeacherNotePrompt("homework late", "en", "Aarav")).toMatch(/do not guess the child's gender/i);
  });

  it("cleans quotes and markdown and keeps at most 60 words", () => {
    expect(cleanTeacherNote('"**Dear Teacher,** Aarav was unwell."')).toBe("Dear Teacher, Aarav was unwell.");
    const long = Array.from({ length: 80 }, (_, i) => `w${i}`).join(" ");
    expect(cleanTeacherNote(long).split(/\s+/)).toHaveLength(60);
  });
});
