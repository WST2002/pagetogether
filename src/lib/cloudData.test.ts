import { describe, expect, it } from "vitest";
import { parsePageResult } from "./pageResult";
import { progressFromPage, parseModelList, weekSummary, type ProgressEntry } from "./cloudData";

const DAY = 86_400_000;
const NOW = 100 * DAY;
const entry = (topic: string, correct: number, total: number, daysAgo = 1): ProgressEntry => ({
  subject: "Maths",
  topic,
  correct,
  total,
  at: NOW - daysAgo * DAY,
});

describe("weekSummary", () => {
  it("calls a topic weak below 60% and strong at 60% or more", () => {
    expect(weekSummary([entry("Fractions", 1, 4), entry("Place value", 3, 3)], NOW)).toEqual({
      strong: ["Place value"],
      weak: ["Fractions"],
    });
  });

  it("adds up several pages of the same topic", () => {
    expect(weekSummary([entry("Fractions", 1, 4), entry("Fractions", 4, 4)], NOW)).toEqual({ strong: ["Fractions"], weak: [] });
  });

  it("ignores entries older than 7 days and topics with nothing checked", () => {
    expect(weekSummary([entry("Old", 0, 5, 8), entry("Empty", 0, 0)], NOW)).toEqual({ strong: [], weak: [] });
  });

  it("treats topic names case- and space-insensitively", () => {
    expect(weekSummary([entry("fractions ", 0, 2), entry("Fractions", 0, 2)], NOW).weak).toEqual(["Fractions"]);
  });
});

describe("progressFromPage", () => {
  it("counts only the items that were actually checked, and keeps no question text", () => {
    const page = parsePageResult(
      JSON.stringify({
        subject: "Maths",
        topic: "Addition",
        teacherNote: "Good",
        items: [
          { question: "1 + 1", childAnswer: "2" },
          { question: "2 + 2", childAnswer: "5" },
          { question: "Write your name", childAnswer: "Aarav" },
        ],
      }),
    );
    const progress = progressFromPage(page, NOW);
    expect(progress).toEqual({ subject: "Maths", topic: "Addition", correct: 1, total: 2, at: NOW });
    expect(JSON.stringify(progress)).not.toMatch(/Aarav|name|1 \+ 1/);
  });

  it("returns nothing when no item could be checked", () => {
    const page = parsePageResult('{"subject":"English","topic":"Story","items":[{"question":"Write a story","childAnswer":"Once"}],"teacherNote":""}');
    expect(progressFromPage(page, NOW)).toBeNull();
  });

  it("caps very long subject and topic text", () => {
    const page = parsePageResult(
      JSON.stringify({ subject: "M".repeat(200), topic: "T".repeat(200), items: [{ question: "1 + 1", childAnswer: "2" }], teacherNote: "" }),
    );
    const progress = progressFromPage(page, NOW);
    expect(progress?.subject).toHaveLength(60);
    expect(progress?.topic).toHaveLength(60);
  });
});

describe("parseModelList", () => {
  it("reads a Remote Config list of model names", () => {
    expect(parseModelList('["gemini-a", "gemini-b"]', ["x"])).toEqual(["gemini-a", "gemini-b"]);
  });

  it("falls back to the built-in list for empty or broken values", () => {
    expect(parseModelList("", ["x"])).toEqual(["x"]);
    expect(parseModelList("not json", ["x"])).toEqual(["x"]);
    expect(parseModelList("[]", ["x"])).toEqual(["x"]);
    expect(parseModelList('[1, "", "ok"]', ["x"])).toEqual(["ok"]);
  });
});
