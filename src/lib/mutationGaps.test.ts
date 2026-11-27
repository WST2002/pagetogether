import { describe, expect, it } from "vitest";
import { checkArithmetic } from "./checkArithmetic";
import { applyCloudVerdicts, parsePageResult } from "./pageResult";
import { storyFor } from "./objectStory";

describe("gaps found by mutation testing: checkArithmetic", () => {
  it("checks a question that already contains the child's answer", () => {
    expect(checkArithmetic("12 + 7 = 19", "19")).toMatchObject({ decidable: true, correct: true });
  });

  it("refuses dangling or doubled operators", () => {
    expect(checkArithmetic("5 + -", "5")).toEqual({ decidable: false });
    expect(checkArithmetic("3 x", "3")).toEqual({ decidable: false });
    expect(checkArithmetic("(3)(4) + 1", "13")).toEqual({ decidable: false });
    expect(checkArithmetic("(2 + 3", "5")).toEqual({ decidable: false });
  });

  it("never divides by a zero made inside brackets", () => {
    expect(checkArithmetic("5 ÷ (2 - 2)", "0")).toEqual({ decidable: false });
  });
});

describe("gaps found by mutation testing: parsePageResult", () => {
  it("splits the answer out of the question when the answer field is empty", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "12 + 7 = 19", childAnswer: "" }] }));
    expect(page.items[0]).toMatchObject({ question: "12 + 7", childAnswer: "19", status: "correct" });
  });

  it("does not treat a blank after '=' as an answer: the sum was left blank", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "6 + 6 = ____", childAnswer: "" }] }));
    expect(page.items[0]).toMatchObject({ question: "6 + 6 = ____", childAnswer: "", status: "needs-attention", expected: "12" });
  });

  it("keeps a separate answer even when the question has '='", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "12 + 7 =", childAnswer: "19" }] }));
    expect(page.items[0]).toMatchObject({ childAnswer: "19", status: "correct" });
  });

  it("marks an open answer correct when the cloud says so", () => {
    const page = applyCloudVerdicts(parsePageResult(JSON.stringify({ items: [{ question: "Opposite of hot", childAnswer: "cold" }] })), [
      { index: 0, correct: true },
    ]);
    expect(page.items[0]).toMatchObject({ status: "correct", source: "cloud" });
    expect(page.items[0].expected).toBeUndefined();
  });
});

describe("gaps found by mutation testing: storyFor", () => {
  it("shares fractions with more than one part", () => {
    expect(storyFor("3/4 of 8")?.steps.map((s) => s.count)).toEqual([8, 4, 6]);
    expect(storyFor("3/4 of 8")?.steps[2]).toMatchObject({ count: 6, vars: { a: 3, n: 6 } });
    expect(storyFor("1/4 of 4")?.steps[2]).toMatchObject({ count: 1, vars: { a: 1, n: 1 } });
  });

  it("refuses fractions that are not proper or too big to draw", () => {
    expect(storyFor("5/4 of 8")).toBeNull();
    expect(storyFor("1/1 of 8")).toBeNull();
    expect(storyFor("1/2 of 30")).toBeNull();
  });

  it("draws up to the limits and not beyond", () => {
    expect(storyFor("10 + 10")).not.toBeNull();
    expect(storyFor("11 + 10")).toBeNull();
    expect(storyFor("20 - 5")).not.toBeNull();
    expect(storyFor("21 - 5")).toBeNull();
    expect(storyFor("10 x 10")).not.toBeNull();
    expect(storyFor("11 x 2")).toBeNull();
    expect(storyFor("2 - 5")).toBeNull();
  });

  it("uses the right step for each kind of story", () => {
    expect(storyFor("1 + 1")?.steps.map((s) => s.key)).toEqual(["story.add.start", "story.add.more", "story.add.total"]);
    expect(storyFor("1 - 0")?.steps.map((s) => s.key)).toEqual(["story.subtract.start", "story.subtract.away", "story.subtract.left"]);
    expect(storyFor("1 x 1")?.steps.map((s) => s.key)).toEqual(["story.multiply.rows", "story.multiply.each", "story.multiply.total"]);
    expect(storyFor("3 - 1")).toMatchObject({ objects: "mango" });
  });

  it("finds place value written without a space and pads two-digit numbers", () => {
    expect(storyFor("placevalue of 4 in 45")?.steps.map((s) => s.count)).toEqual([0, 4, 5]);
    expect(storyFor("4 + 5")?.kind).toBe("add");
  });
});
