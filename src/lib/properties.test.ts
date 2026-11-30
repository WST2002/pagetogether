import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkArithmetic } from "./checkArithmetic";
import { parsePageResult } from "./pageResult";
import { storyFor } from "./objectStory";

type Op = "+" | "-" | "x" | "÷";

const SCRIPTS = [0x30, 0x966, 0x9e6, 0xae6, 0xbe6, 0xc66];
const inScript = (n: number, zero: number) =>
  String(n).replace(/\d/g, (d) => String.fromCodePoint(zero + Number(d))).replace("-", "−");

const opSymbol = fc.constantFrom<[Op, string[]]>(
  ["+", ["+"]],
  ["-", ["-", "−", "–"]],
  ["x", ["x", "×", "*", "X"]],
  ["÷", ["÷", "/"]],
);
const label = fc.constantFrom("", "Q1) ", "q12. ", "(a) ", "b) ", "3) ", "प्र.2 ");
const tail = fc.constantFrom("", " = ?", " =", " = ____", "=");
const answerWrap = fc.constantFrom(
  (s: string) => s,
  (s: string) => ` ${s} `,
  (s: string) => `Ans: ${s}`,
  (s: string) => `${s} ✓`,
  (s: string) => `Answer - ${s}`,
);

const problem = fc
  .record({
    a: fc.integer({ min: 0, max: 999 }),
    b: fc.integer({ min: 1, max: 99 }),
    op: opSymbol,
    symbolIndex: fc.nat(),
    script: fc.constantFrom(...SCRIPTS),
    label,
    tail,
    wrap: answerWrap,
    spaces: fc.constantFrom(" ", "", "  "),
  })
  .map(({ a, b, op, symbolIndex, script, label: lbl, tail: end, wrap, spaces }) => {
    const [kind, symbols] = op;
    const dividend = kind === "÷" ? a * b : a;
    const result = kind === "+" ? dividend + b : kind === "-" ? dividend - b : kind === "x" ? dividend * b : dividend / b;
    const symbol = symbols[symbolIndex % symbols.length];
    const question = `${lbl}${inScript(dividend, script)}${spaces}${symbol}${spaces}${inScript(b, script)}${end}`;
    return { question, result, script, wrap };
  });

describe("checkArithmetic properties", () => {
  it("always accepts the exact right answer, in any script and format", () => {
    fc.assert(
      fc.property(problem, ({ question, result, script, wrap }) => {
        const check = checkArithmetic(question, wrap(inScript(result, script)));
        expect(check).toMatchObject({ decidable: true, correct: true });
      }),
      { numRuns: 3000 },
    );
  });

  it("never accepts a wrong answer", () => {
    fc.assert(
      fc.property(problem, fc.integer({ min: -50, max: 50 }).filter((d) => d !== 0), ({ question, result, script, wrap }, delta) => {
        const check = checkArithmetic(question, wrap(inScript(result + delta, script)));
        expect(check.decidable && check.correct).toBe(false);
      }),
      { numRuns: 3000 },
    );
  });

  it("never throws on any text", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), fc.string({ maxLength: 30 }), (question, answer) => {
        expect(() => checkArithmetic(question, answer)).not.toThrow();
      }),
      { numRuns: 3000 },
    );
  });

  it("never marks a decimal sum correct unless it is exactly right", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 1, max: 99 }), (x, y, nudge) => {
        const a = x / 100;
        const b = y / 100;
        const right = Math.round((a + b) * 100) / 100;
        const wrong = Math.round((right + nudge / 100) * 100) / 100;
        expect(checkArithmetic(`${a} + ${b}`, String(right))).toMatchObject({ decidable: true, correct: true });
        expect(checkArithmetic(`${a} + ${b}`, String(wrong))).toMatchObject({ decidable: true, correct: false });
      }),
      { numRuns: 2000 },
    );
  });
});

describe("parsePageResult properties", () => {
  it("either parses or throws the friendly error, for any text", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.jsonValue().map((v) => JSON.stringify(v))), (raw) => {
        try {
          const page = parsePageResult(raw);
          expect(Array.isArray(page.items)).toBe(true);
          page.needsCloud.forEach((index) => expect(page.items[index].status).toBe("please-check"));
        } catch (error) {
          expect((error as Error).message).toMatch(/^Could not read the page/);
        }
      }),
      { numRuns: 3000 },
    );
  });
});

describe("storyFor properties", () => {
  it("ends every arithmetic story on the true answer", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10 }), fc.integer({ min: 0, max: 10 }), fc.constantFrom("+", "-", "x"), (a, b, op) => {
        const story = storyFor(`${a} ${op} ${b}`);
        const truth = op === "+" ? a + b : op === "-" ? a - b : a * b;
        if (story) expect(story.steps[story.steps.length - 1].count).toBe(truth);
        if (op === "-" && b > a) expect(story).toBeNull();
      }),
      { numRuns: 1000 },
    );
  });
});

type Expr = { text: string; num: bigint; den: bigint };

const gcd = (x: bigint, y: bigint): bigint => (y === 0n ? (x < 0n ? -x : x) : gcd(y, x % y));
const make = (text: string, num: bigint, den: bigint): Expr => {
  const sign = den < 0n ? -1n : 1n;
  const g = gcd(num, den) || 1n;
  return { text, num: (sign * num) / g, den: (sign * den) / g };
};

const leaf = fc.integer({ min: 0, max: 50 }).map((n) => make(String(n), BigInt(n), 1n));
const exprTree: fc.Arbitrary<Expr> = fc.letrec<{ e: Expr }>((tie) => ({
  e: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    leaf,
    fc
      .tuple(tie("e"), fc.constantFrom("+", "-", "×", "÷"), tie("e"), fc.boolean())
      .filter(([, op, right]) => !(op === "÷" && right.num === 0n))
      .map(([left, op, right, brackets]) => {
        const l = `(${left.text})`;
        const r = `(${right.text})`;
        const text = brackets ? `(${l} ${op} ${r})` : `${l} ${op} ${r}`;
        if (op === "+") return make(text, left.num * right.den + right.num * left.den, left.den * right.den);
        if (op === "-") return make(text, left.num * right.den - right.num * left.den, left.den * right.den);
        if (op === "×") return make(text, left.num * right.num, left.den * right.den);
        return make(text, left.num * right.den, left.den * right.num);
      }),
  ),
})).e;

// The same limit as checkArithmetic: larger results are never marked.
const MAX_CHECKABLE = 1_000_000_000n;

describe("checkArithmetic against an exact fraction oracle", () => {
  it("agrees with exact arithmetic on nested expressions with brackets", () => {
    fc.assert(
      fc.property(exprTree, fc.integer({ min: 1, max: 9 }), (expr, nudge) => {
        if (expr.den !== 1n || !/[+×÷]| - /.test(expr.text)) return;
        // Answers above 100 crore are beyond a school notebook: the checker says it cannot tell instead of marking.
        if (expr.num > MAX_CHECKABLE || expr.num < -MAX_CHECKABLE) {
          expect(checkArithmetic(expr.text, expr.num.toString())).toEqual({ decidable: false });
          return;
        }
        const right = expr.num.toString();
        const wrong = (expr.num + BigInt(nudge)).toString();
        expect(checkArithmetic(expr.text, right)).toMatchObject({ decidable: true, correct: true });
        expect(checkArithmetic(expr.text, wrong)).toMatchObject({ decidable: true, correct: false });
      }),
      { numRuns: 3000 },
    );
  });

  it("accepts the exact fraction answer when the result is not whole", () => {
    fc.assert(
      fc.property(exprTree, (expr) => {
        if (expr.den === 1n || expr.den > 1000n) return;
        if (expr.num > MAX_CHECKABLE * expr.den || expr.num < -MAX_CHECKABLE * expr.den) return;
        expect(checkArithmetic(expr.text, `${expr.num}/${expr.den}`)).toMatchObject({ decidable: true, correct: true });
      }),
      { numRuns: 3000 },
    );
  });
});
