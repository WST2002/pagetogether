import { describe, expect, it } from "vitest";
import { checkArithmetic } from "./checkArithmetic";

const isCorrect = (question: string, answer: string) => {
  const check = checkArithmetic(question, answer);
  return check.decidable && check.correct;
};

describe("checkArithmetic", () => {
  it("marks a correct addition as correct", () => {
    expect(checkArithmetic("Q1) 12 + 7 = ?", "19")).toEqual({ decidable: true, correct: true, expected: 19 });
  });

  it("marks a wrong subtraction as wrong and gives the right answer", () => {
    expect(checkArithmetic("Q2) 15 - 8 = ?", "6")).toEqual({ decidable: true, correct: false, expected: 7 });
  });

  it("understands multiplication written as x, × or *", () => {
    expect(isCorrect("3 x 4", "12")).toBe(true);
    expect(isCorrect("3 × 4", "12")).toBe(true);
    expect(isCorrect("3 * 4", "13")).toBe(false);
  });

  it("understands division written as ÷ or /", () => {
    expect(isCorrect("20 ÷ 5", "4")).toBe(true);
    expect(isCorrect("21 / 7", "3")).toBe(true);
  });

  it("understands 'a/b of n' fractions", () => {
    expect(checkArithmetic("Q3) 1/2 of 8 = ?", "4")).toEqual({ decidable: true, correct: true, expected: 4 });
    expect(isCorrect("3/4 of 12", "8")).toBe(false);
  });

  it("reads the child's answer even with extra words or spaces", () => {
    expect(isCorrect("12 + 7", " 19 ")).toBe(true);
    expect(isCorrect("12 + 7", "Ans: 19")).toBe(true);
  });

  it("follows the order of operations", () => {
    expect(isCorrect("2 + 3 x 4", "14")).toBe(true);
  });

  it("handles decimals", () => {
    expect(isCorrect("2.5 + 1.25", "3.75")).toBe(true);
  });

  it("says it cannot decide when the question is not plain arithmetic", () => {
    expect(checkArithmetic("Write the opposite of hot", "cold")).toEqual({ decidable: false });
    expect(checkArithmetic("Solve: x + 3 = 5", "2")).toEqual({ decidable: false });
  });

  it("says it cannot decide when the child's answer has no number", () => {
    expect(checkArithmetic("12 + 7", "")).toEqual({ decidable: false });
  });

  it("never divides by zero", () => {
    expect(checkArithmetic("5 ÷ 0", "0")).toEqual({ decidable: false });
  });
});
