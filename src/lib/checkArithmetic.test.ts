import { describe, expect, it } from "vitest";
import { checkArithmetic, formatExpected } from "./checkArithmetic";

const verdict = (question: string, answer: string) => {
  const check = checkArithmetic(question, answer);
  return check.decidable ? (check.correct ? "correct" : "wrong") : "undecidable";
};

describe("checkArithmetic", () => {
  it("marks a sum left blank as needing attention, with the right answer", () => {
    expect(checkArithmetic("3 x 4", "")).toEqual({ decidable: true, correct: false, expected: 12 });
    expect(checkArithmetic("3/4 of 12 =", "  ")).toEqual({ decidable: true, correct: false, expected: 9 });
  });

  it("marks a correct addition as correct", () => {
    expect(checkArithmetic("Q1) 12 + 7 = ?", "19")).toEqual({ decidable: true, correct: true, expected: 19 });
  });

  it("marks a wrong subtraction as wrong and gives the right answer", () => {
    expect(checkArithmetic("Q2) 15 - 8 = ?", "6")).toEqual({ decidable: true, correct: false, expected: 7 });
  });

  it("understands multiplication written as x, × or *", () => {
    expect(verdict("3 x 4", "12")).toBe("correct");
    expect(verdict("3 × 4", "12")).toBe("correct");
    expect(verdict("3 * 4", "13")).toBe("wrong");
  });

  it("understands division written as ÷ or /", () => {
    expect(verdict("20 ÷ 5", "4")).toBe("correct");
    expect(verdict("21 / 7", "3")).toBe("correct");
  });

  it("understands 'a/b of n' fractions", () => {
    expect(checkArithmetic("Q3) 1/2 of 8 = ?", "4")).toEqual({ decidable: true, correct: true, expected: 4 });
    expect(verdict("3/4 of 12", "8")).toBe("wrong");
  });

  it("follows the order of operations", () => {
    expect(verdict("2 + 3 x 4", "14")).toBe("correct");
  });

  it("handles decimals", () => {
    expect(verdict("2.5 + 1.25", "3.75")).toBe("correct");
  });

  it("never treats the first number as a question label", () => {
    expect(verdict("12 - 3 + 4", "13")).toBe("correct");
    expect(verdict("10 - 4 - 2", "4")).toBe("correct");
    expect(verdict("5 - 2 x 3", "-1")).toBe("correct");
    expect(verdict("8 / 2 / 2", "2")).toBe("correct");
  });

  it("removes common question labels", () => {
    expect(verdict("Q10. 3 + 4", "7")).toBe("correct");
    expect(verdict("(a) 6 + 2", "8")).toBe("correct");
    expect(verdict("b) 9 - 3", "6")).toBe("correct");
    expect(verdict("2) 5 + 5", "10")).toBe("correct");
    expect(verdict("प्र.1 4 + 4", "8")).toBe("correct");
  });

  it("reads the child's answer in many written forms", () => {
    expect(verdict("12 + 7", " 19 ")).toBe("correct");
    expect(verdict("12 + 7", "Ans: 19")).toBe("correct");
    expect(verdict("12 + 7", "12 + 7 = 19")).toBe("correct");
    expect(verdict("12 + 7", "19 ✓")).toBe("correct");
    expect(verdict("12 + 7", "Q1) 19")).toBe("correct");
    expect(verdict("999 + 1", "1,000")).toBe("correct");
    expect(verdict("0.25 + 0.25", ".5")).toBe("correct");
  });

  it("reads fraction answers", () => {
    expect(verdict("1/2 + 1/4", "3/4")).toBe("correct");
    expect(verdict("1 ÷ 2", "1/2")).toBe("correct");
    expect(verdict("1 ÷ 2", "1/3")).toBe("wrong");
  });

  it("accepts a rounded decimal for division that does not end", () => {
    expect(verdict("10 / 3", "3.33")).toBe("correct");
    expect(verdict("10 / 3", "3.5")).toBe("wrong");
  });

  it("accepts quotient and remainder", () => {
    expect(verdict("17 ÷ 5", "3 R 2")).toBe("correct");
    expect(verdict("17 ÷ 5", "3 R 1")).toBe("wrong");
  });

  it("understands Unicode minus signs and negative answers", () => {
    expect(verdict("15 − 8", "7")).toBe("correct");
    expect(verdict("3 - 8", "−5")).toBe("correct");
    expect(verdict("3 – 8", "-5")).toBe("correct");
    expect(verdict("-3 + 5", "2")).toBe("correct");
  });

  it("understands Devanagari digits", () => {
    expect(verdict("१२ + ७", "१९")).toBe("correct");
    expect(verdict("१५ − ८", "६")).toBe("wrong");
  });

  it("requires an exact decimal when the sum ends", () => {
    expect(verdict("2.5 + 1.25", "3.8")).toBe("wrong");
    expect(verdict("2.5 + 1.25", "3.7")).toBe("wrong");
    expect(verdict("0.25 + 0.1", "0.4")).toBe("wrong");
    expect(verdict("1.45 + 0.1", "1.5")).toBe("wrong");
    expect(verdict("0.25 + 0.1", "0.35")).toBe("correct");
  });

  it("gives 'of' priority over division (BODMAS)", () => {
    expect(verdict("8 ÷ 1/2 of 4", "4")).toBe("correct");
  });

  it("reads money and labelled answers without eating signs or digits", () => {
    expect(verdict("12 + 7", "Rs.19")).toBe("correct");
    expect(verdict("12 + 7", "₹19")).toBe("correct");
    expect(verdict("3 - 8", "Ans -5")).toBe("correct");
    expect(checkArithmetic("3 x 4", "3×4")).toEqual({ decidable: false });
    expect(verdict("3 x 4", "12 ✗")).toBe("correct");
  });

  it("understands other Indian digit scripts and lakh commas", () => {
    expect(verdict("১২ + ৭", "১৯")).toBe("correct");
    expect(verdict("૧૨ + ૭", "૧૯")).toBe("correct");
    expect(verdict("99999 + 1", "1,00,000")).toBe("correct");
  });

  it("checks remainders when the dividend has brackets", () => {
    expect(verdict("(17) / 5", "3 R 2")).toBe("correct");
  });

  it("ignores blanks after the equals sign", () => {
    expect(verdict("6 + 6 = ____", "12")).toBe("correct");
  });

  it("says it cannot decide when the question is not plain arithmetic", () => {
    expect(checkArithmetic("Write the opposite of hot", "cold")).toEqual({ decidable: false });
    expect(checkArithmetic("Solve: x + 3 = 5", "2")).toEqual({ decidable: false });
  });

  it("says it cannot decide when the answer is unclear", () => {
    expect(checkArithmetic("12 + 7", "1 9")).toEqual({ decidable: false });
    expect(checkArithmetic("12 + 7", "19 or 20")).toEqual({ decidable: false });
  });

  it("does not judge numbers beyond school size, where rounding could hide a wrong digit", () => {
    expect(checkArithmetic("999999 x 999999", "999998000001")).toEqual({ decidable: false });
    expect(verdict("99999 x 9999", "999890001")).toBe("correct");
    expect(verdict("99999 x 9999", "999890002")).toBe("wrong");
  });

  it("never divides by zero", () => {
    expect(checkArithmetic("5 ÷ 0", "0")).toEqual({ decidable: false });
  });
});

describe("formatExpected", () => {
  it("shows the right answer to a fraction sum as a fraction, the way the child is learning it", () => {
    expect(formatExpected("1/3 + 1/3", "2/6", 0.6667)).toBe("2/3");
    expect(formatExpected("1/4 + 1/4", "2/8", 0.5)).toBe("1/2");
    expect(formatExpected("5/6 - 1/2", "4/4", 0.3333)).toBe("1/3");
  });

  it("keeps decimals when the child answered in decimals or the sum is a whole number", () => {
    expect(formatExpected("1/4 + 1/4", "0.4", 0.5)).toBe("0.5");
    expect(formatExpected("0.5 + 0.2", "0.6", 0.7)).toBe("0.7");
    expect(formatExpected("1/2 + 1/2", "2", 1)).toBe("1");
    expect(formatExpected("12 ÷ 5", "2", 2.4)).toBe("2.4");
  });

  it("writes the right answer in the same digits the child used", () => {
    expect(formatExpected("९ - ४", "६", 5)).toBe("५");
    expect(formatExpected("১২ + ৮", "২১", 20)).toBe("২০");
    expect(formatExpected("9 - 4", "6", 5)).toBe("5");
  });
});
