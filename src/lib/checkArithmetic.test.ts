import { describe, expect, it } from "vitest";
import { checkArithmetic } from "./checkArithmetic";

describe("checkArithmetic", () => {
  it("marks a correct addition as correct", () => {
    expect(checkArithmetic("Q1) 12 + 7 = ?", "19")).toEqual({ decidable: true, correct: true, expected: 19 });
  });

  it("marks a wrong subtraction as wrong and gives the right answer", () => {
    expect(checkArithmetic("Q2) 15 - 8 = ?", "6")).toEqual({ decidable: true, correct: false, expected: 7 });
  });

  it("understands multiplication written as x, × or *", () => {
    expect(checkArithmetic("3 x 4", "12").correct).toBe(true);
    expect(checkArithmetic("3 × 4", "12").correct).toBe(true);
    expect(checkArithmetic("3 * 4", "13").correct).toBe(false);
  });

  it("understands division written as ÷ or /", () => {
    expect(checkArithmetic("20 ÷ 5", "4").correct).toBe(true);
    expect(checkArithmetic("21 / 7", "3").correct).toBe(true);
  });

  it("understands 'a/b of n' fractions", () => {
    expect(checkArithmetic("Q3) 1/2 of 8 = ?", "4")).toEqual({ decidable: true, correct: true, expected: 4 });
    expect(checkArithmetic("3/4 of 12", "8").correct).toBe(false);
  });

  it("reads the child's answer even with extra words or spaces", () => {
    expect(checkArithmetic("12 + 7", " 19 ").correct).toBe(true);
    expect(checkArithmetic("12 + 7", "Ans: 19").correct).toBe(true);
  });

  it("follows the order of operations", () => {
    expect(checkArithmetic("2 + 3 x 4", "14").correct).toBe(true);
  });

  it("handles decimals", () => {
    expect(checkArithmetic("2.5 + 1.25", "3.75").correct).toBe(true);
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
