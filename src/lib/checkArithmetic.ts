export type ArithmeticCheck =
  | { decidable: true; correct: boolean; expected: number }
  | { decidable: false };

const UNDECIDABLE: ArithmeticCheck = { decidable: false };

function normaliseQuestion(question: string): string | null {
  let q = question.trim();
  q = q.replace(/^\s*(q\s*\d+|\d+)\s*[).:-](?!\d)\s*/i, "");
  q = q.replace(/=\s*\??\s*$/, "").replace(/\?\s*$/, "");
  q = q.replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s+of\s+/gi, "($1/$2)*");
  q = q.replace(/[×xX]/g, "*").replace(/÷/g, "/");
  q = q.replace(/\s+/g, "");
  if (!q || !/^[\d.+\-*/()]+$/.test(q) || !/[+\-*/]/.test(q)) return null;
  return q;
}

type Token = number | "+" | "-" | "*" | "/" | "(" | ")";

function tokenise(expr: string): Token[] | null {
  const tokens: Token[] = [];
  const re = /\d+(?:\.\d+)?|[+\-*/()]/g;
  let match: RegExpExecArray | null;
  let consumed = 0;
  while ((match = re.exec(expr)) !== null) {
    consumed += match[0].length;
    tokens.push(/\d/.test(match[0]) ? Number(match[0]) : (match[0] as Token));
  }
  return consumed === expr.length ? tokens : null;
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

function readNumber(answer: string): number | null {
  const match = answer.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export function checkArithmetic(question: string, childAnswer: string): ArithmeticCheck {
  const expr = normaliseQuestion(question);
  if (!expr) return UNDECIDABLE;
  const tokens = tokenise(expr);
  if (!tokens) return UNDECIDABLE;
  const expected = evaluate(tokens);
  const given = readNumber(childAnswer);
  if (expected === null || given === null) return UNDECIDABLE;
  const rounded = Math.round(expected * 1e9) / 1e9;
  return { decidable: true, correct: Math.abs(rounded - given) < 1e-9, expected: rounded };
}
