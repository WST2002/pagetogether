import { describe, expect, it } from "vitest";
import { t } from "@/i18n/messages";
import { parsePageResult } from "./pageResult";
import { pickStory, storyFor } from "./objectStory";

const scene = (question: string) => {
  const story = storyFor(question);
  return story && { ...story, steps: story.steps.map((s) => ({ count: s.count, text: t("en", s.key, s.vars) })) };
};

describe("storyFor", () => {
  it("turns 'a/b of n' into rotis shared on plates", () => {
    expect(scene("1/2 of 8")).toEqual({
      kind: "fraction",
      objects: "roti",
      steps: [
        { count: 8, text: "Rotis in all: 8" },
        { count: 2, text: "Equal plates: 2" },
        { count: 4, text: "Rotis on 1 of the plates: 4" },
      ],
    });
  });

  it("turns small additions into mangoes coming together", () => {
    expect(scene("Q1) 12 + 7 = ?")).toEqual({
      kind: "add",
      objects: "mango",
      steps: [
        { count: 12, text: "Mangoes: 12" },
        { count: 7, text: "More mangoes: 7" },
        { count: 19, text: "Mangoes in all: 19" },
      ],
    });
  });

  it("turns small subtractions into mangoes taken away", () => {
    expect(storyFor("15 - 8")?.steps.map((step) => step.count)).toEqual([15, 8, 7]);
    expect(storyFor("15 - 8")?.kind).toBe("subtract");
  });

  it("turns multiplication into rows of laddoos", () => {
    expect(scene("3 x 4")).toEqual({
      kind: "multiply",
      objects: "laddoo",
      steps: [
        { count: 3, text: "Rows: 3" },
        { count: 4, text: "Laddoos in each row: 4" },
        { count: 12, text: "Laddoos in all: 12" },
      ],
    });
  });

  it("turns a place-value number into rupee notes and coins", () => {
    expect(scene("Write the place value of 245")).toEqual({
      kind: "place-value",
      objects: "note",
      steps: [
        { count: 2, text: "₹100 notes: 2" },
        { count: 4, text: "₹10 notes: 4" },
        { count: 5, text: "₹1 coins: 5" },
      ],
    });
  });

  it("gives no story when the numbers are too big to draw", () => {
    expect(storyFor("345 + 678")).toBeNull();
    expect(storyFor("12 x 15")).toBeNull();
  });

  it("gives no story for questions that are not maths", () => {
    expect(storyFor("Write the opposite of hot")).toBeNull();
  });

  it("draws only when the whole question is one simple step", () => {
    expect(storyFor("2.5 + 1.25")).toBeNull();
    expect(storyFor("2 + 3 x 4")).toBeNull();
    expect(storyFor("12 - 3 + 4")).toBeNull();
  });

  it("ignores the question label and uses the right number for place value", () => {
    expect(storyFor("12) Write the place value of 7 in 375")?.steps.map((step) => step.count)).toEqual([3, 7, 5]);
    expect(storyFor("Q2) 4 + 3")?.steps.map((step) => step.count)).toEqual([4, 3, 7]);
  });

  it("skips decimal numbers for place value", () => {
    expect(storyFor("place value of 5 in 2.45")).toBeNull();
  });

  it("understands Devanagari digits and Unicode minus", () => {
    expect(storyFor("१५ − ८")?.steps.map((step) => step.count)).toEqual([15, 8, 7]);
  });

  it("gives no story when a fraction does not share equally", () => {
    expect(storyFor("1/3 of 8")).toBeNull();
  });
});

describe("pickStory", () => {
  const page = (topic: string, items: [string, string][]) =>
    parsePageResult(JSON.stringify({ subject: "Maths", topic, teacherNote: "", items: items.map(([question, childAnswer]) => ({ question, childAnswer })) }));

  it("prefers the story that matches the page's topic", () => {
    const picked = pickStory(page("Fractions", [["12 + 7", "19"], ["1/2 of 8", "4"]]));
    expect(picked?.scene.kind).toBe("fraction");
    expect(picked?.question).toBe("1/2 of 8");
  });

  it("shows the question without its label or blank answer", () => {
    expect(pickStory(page("Fractions", [["Q4) 3/4 of 12 = ?", "8"]]))?.question).toBe("3/4 of 12");
  });

  it("among topic matches, shows the one the child got wrong", () => {
    expect(pickStory(page("Fractions", [["1/2 of 8", "4"], ["3/4 of 12", "8"]]))?.question).toBe("3/4 of 12");
  });

  it("otherwise shows a question the child got wrong", () => {
    expect(pickStory(page("Revision", [["12 + 7", "19"], ["3 x 4", "13"]]))?.question).toBe("3 x 4");
  });

  it("falls back to the first question that has a story, or nothing", () => {
    expect(pickStory(page("Revision", [["Write a story", "x"], ["2 + 2", "4"]]))?.question).toBe("2 + 2");
    expect(pickStory(page("English", [["hot", "cold"]]))).toBeNull();
  });
});
