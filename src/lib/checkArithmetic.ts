export type ArithmeticCheck =
  | { decidable: true; correct: boolean; expected: number }
  | { decidable: false };

const UNDECIDABLE: ArithmeticCheck = { decidable: false };
const EPSILON = 1e-9;
const MAX_CHECKABLE = 1e9;
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(EPSILON, 1e-12 * Math.max(Math.abs(a), Math.abs(b)));

const DIGIT_ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x1c50];

function toAsciiDigits(value: string): string {
  return value.replace(/\p{Nd}/gu, (digit) => {
    const code = digit.codePointAt(0) ?? 0;
    const zero = DIGIT_ZEROS.find((base) => code >= base && code <= base + 9);
    return zero === undefined ? digit : String(code - zero);
  });
}

export function normaliseText(value: string): string {
  return toAsciiDigits(value)
    .replace(/[−–—]/g, "-")
    .replace(/·/g, "*")
    .replace(/⁄/g, "/")
    .replace(/\d{1,3}(?:,\d{2})+,\d{3}(?![\d,])|\d{1,3}(?:,\d{3})+(?![\d,])/g, (number) => number.replace(/,/g, ""));
}

const LABELS = [
  /^\s*q\s*\d+\s*[).:]?\s*/i,
  /^\s*प्र\s*\.?\s*\d+\s*[).:]?\s*/,
  /^\s*\(?[a-z]\)\s*/i,
  /^\s*\d+\s*[).:](?=\s)\s*/,
];

function stripLabel(value: string): string {
  for (const label of LABELS) {
    if (label.test(value)) return value.replace(label, "");
  }
  return value;
}

export function cleanQuestion(question: string): string {
  return stripLabel(normaliseText(question).trim());
}

function normaliseQuestion(question: string): string | null {
  let q = cleanQuestion(question);
  q = q.replace(/=\s*[_?.\s]*$/, "");
  if (q.includes("=")) q = q.slice(0, q.indexOf("="));
  q = q.replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s+of\s+(\d+(?:\.\d+)?)/gi, "(($1/$2)*$3)");
  q = q.replace(/[×xX]/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!q || !/^[\d.+\-*/()]+$/.test(q) || !/\d[+\-*/(]|\)[+\-*/]/.test(q)) return null;
  return q;
}

type Token = number | "+" | "-" | "*" | "/" | "(" | ")";

function tokenise(expr: string): Token[] | null {
  const tokens: Token[] = [];
  const re = /\d+(?:\.\d+)?|\.\d+|[+\-*/()]/g;
  let match: RegExpExecArray | null;
  let consumed = 0;
  let negateNext = false;
  while ((match = re.exec(expr)) !== null) {
    consumed += match[0].length;
    const part = match[0];
    const previous = tokens[tokens.length - 1];
    const expectsValue = previous === undefined || (typeof previous !== "number" && previous !== ")");
    if (part === "-" && expectsValue) {
      negateNext = !negateNext;
      continue;
    }
    if (/\d/.test(part)) {
      tokens.push(negateNext ? -Number(part) : Number(part));
      negateNext = false;
    } else {
      if (negateNext) return null;
      tokens.push(part as Token);
    }
  }
  return consumed === expr.length && !negateNext ? tokens : null;
}

const PRECEDENCE: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2 };

function evaluate(tokens: Token[]): number | null {
  const output: number[] = [];
  const ops: Token[] = [];
  const apply = (): boolean => {
    const op = ops.pop();
    const b = output.pop();
    const a = output.pop();
    if (a === undefined || b === undefined) return false;
    if (op === "/" && b === 0) return false;
    output.push(op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b);
    return true;
  };
  for (const token of tokens) {
    if (typeof token === "number") output.push(token);
    else if (token === "(") ops.push(token);
    else if (token === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") if (!apply()) return null;
      if (ops.pop() !== "(") return null;
    } else {
      while (ops.length && ops[ops.length - 1] !== "(" && PRECEDENCE[ops[ops.length - 1] as string] >= PRECEDENCE[token]) {
        if (!apply()) return null;
      }
      ops.push(token);
    }
  }
  while (ops.length) {
    if (ops[ops.length - 1] === "(" || !apply()) return null;
  }
  return output.length === 1 && Number.isFinite(output[0]) ? output[0] : null;
}

type ChildAnswer =
  | { kind: "value"; value: number; decimals: number }
  | { kind: "fraction"; value: number }
  | { kind: "remainder"; quotient: number; remainder: number };

export function readChildAnswer(answer: string): ChildAnswer | null {
  let a = normaliseText(answer).trim();
  if (a.includes("=")) a = a.slice(a.lastIndexOf("=") + 1);
  a = a.replace(/^\s*(?:rs\.?|inr|₹)\s*/i, "");
  a = stripLabel(a).replace(/^\s*[a-z]+\s*(?::|-(?=\s))\s*/i, "");
  a = a.replace(/^\s*(?:rs\.?|inr|₹)\s*/i, "");
  a = a.replace(/[✓✔☑]/g, "").replace(/(^|[^\d\s])\s*[✗✘×]|[✗✘×]\s*(?=$|[^\d\s])/g, "$1").trim();

  const remainder = a.match(/^(-?\d+)\s*(?:r|rem|remainder)\.?\s*(\d+)$/i);
  if (remainder) return { kind: "remainder", quotient: Number(remainder[1]), remainder: Number(remainder[2]) };

  const fraction = a.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const bottom = Number(fraction[2]);
    return bottom === 0 ? null : { kind: "fraction", value: Number(fraction[1]) / bottom };
  }

  const numbers = a.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? [];
  if (numbers.length !== 1) return null;
  const decimals = numbers[0].includes(".") ? numbers[0].split(".")[1].length : 0;
  return { kind: "value", value: Number(numbers[0]), decimals };
}

const isWhole = (value: number) => close(value, Math.round(value));

export function checkArithmetic(question: string, childAnswer: string): ArithmeticCheck {
  const expr = normaliseQuestion(question);
  if (!expr) return UNDECIDABLE;
  const tokens = tokenise(expr);
  if (!tokens) return UNDECIDABLE;
  const expected = evaluate(tokens);
  // A sum the child left blank is not done: it needs attention, and the parent sees the right answer.
  if (childAnswer.trim() === "" && expected !== null && Math.abs(expected) <= MAX_CHECKABLE) {
    return { decidable: true, correct: false, expected: Math.round(expected * 1e4) / 1e4 };
  }
  const given = readChildAnswer(childAnswer);
  if (expected === null || given === null || Math.abs(expected) > MAX_CHECKABLE) return UNDECIDABLE;
  const shown = Math.round(expected * 1e4) / 1e4;

  if (given.kind === "remainder") {
    const division = expr.replace(/[()]/g, "").match(/^(\d+)\/(\d+)$/);
    if (!division) return UNDECIDABLE;
    const [dividend, divisor] = [Number(division[1]), Number(division[2])];
    const correct = given.quotient === Math.floor(dividend / divisor) && given.remainder === dividend % divisor;
    return { decidable: true, correct, expected: shown };
  }

  if (given.kind === "fraction" || isWhole(expected)) {
    return { decidable: true, correct: close(given.value, expected), expected: shown };
  }

  const terminates = close(Math.round(expected * 1e6) / 1e6, expected);
  if (terminates) {
    return { decidable: true, correct: close(given.value, expected), expected: shown };
  }
  if (given.decimals === 0) return UNDECIDABLE;
  const tolerance = 0.5 * 10 ** -given.decimals + EPSILON;
  return { decidable: true, correct: Math.abs(given.value - expected) <= tolerance, expected: shown };
}

// The simplest fraction n/d (d up to 100) within the rounding of a shown answer.
function asFraction(value: number): string | null {
  for (let bottom = 2; bottom <= 100; bottom++) {
    const top = Math.round(value * bottom);
    if (Math.abs(value - top / bottom) <= 5e-5) return `${top}/${bottom}`;
  }
  return null;
}

function inChildDigits(text: string, childAnswer: string, question: string): string {
  const code = `${childAnswer}${question}`.match(/\p{Nd}/gu)?.find((digit) => !/[0-9]/.test(digit))?.codePointAt(0) ?? 0;
  const zero = DIGIT_ZEROS.find((base) => code >= base && code <= base + 9);
  return zero === undefined ? text : text.replace(/[0-9]/g, (digit) => String.fromCodePoint(zero + Number(digit)));
}

// The right answer as a teacher would write it: a fraction for fraction sums, in the child's own digits.
export function formatExpected(question: string, childAnswer: string, expected: number): string {
  const fractions = /\d\s*\/\s*\d/.test(normaliseText(question)) && !normaliseText(childAnswer).includes(".");
  const shown = !isWhole(expected) && fractions ? (asFraction(expected) ?? String(expected)) : String(expected);
  return inChildDigits(shown, childAnswer, question);
}
