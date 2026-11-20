import { describe, expect, it } from "vitest";
import { storyFor } from "./objectStory";

describe("storyFor", () => {
  it("turns 'a/b of n' into rotis shared on plates", () => {
    expect(storyFor("1/2 of 8")).toEqual({
      kind: "fraction",
      objects: "roti",
      steps: [
        { count: 8, label: "8 rotis" },
        { count: 2, label: "cut into 2 equal parts" },
        { count: 4, label: "1 part = 4 rotis" },
      ],
    });
  });

  it("turns small additions into mangoes coming together", () => {
    expect(storyFor("Q1) 12 + 7 = ?")).toEqual({
      kind: "add",
      objects: "mango",
      steps: [
        { count: 12, label: "12 mangoes" },
        { count: 7, label: "7 more mangoes" },
        { count: 19, label: "19 mangoes in all" },
      ],
    });
  });

  it("turns small subtractions into mangoes taken away", () => {
    expect(storyFor("15 - 8")?.steps.map((step) => step.count)).toEqual([15, 8, 7]);
    expect(storyFor("15 - 8")?.kind).toBe("subtract");
  });

  it("turns multiplication into rows of laddoos", () => {
    expect(storyFor("3 x 4")).toEqual({
      kind: "multiply",
      objects: "laddoo",
      steps: [
        { count: 3, label: "3 rows" },
        { count: 4, label: "4 laddoos in each row" },
        { count: 12, label: "12 laddoos" },
      ],
    });
  });

  it("turns a place-value number into rupee notes and coins", () => {
    expect(storyFor("Write the place value of 245")).toEqual({
      kind: "place-value",
      objects: "note",
      steps: [
        { count: 2, label: "2 notes of ₹100" },
        { count: 4, label: "4 notes of ₹10" },
        { count: 5, label: "5 coins of ₹1" },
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
