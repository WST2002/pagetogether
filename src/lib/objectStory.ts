import { cleanQuestion } from "./checkArithmetic";

export type StoryKind = "fraction" | "add" | "subtract" | "multiply" | "place-value";
export type StoryObject = "roti" | "mango" | "laddoo" | "note";

export interface StoryStep {
  count: number;
  label: string;
}

export interface ObjectStoryScene {
  kind: StoryKind;
  objects: StoryObject;
  steps: StoryStep[];
}

const MAX_ADD = 20;
const MAX_FACTOR = 10;
const MAX_FRACTION_WHOLE = 24;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function fractionStory(question: string): ObjectStoryScene | null {
  const match = question.match(/^(\d+)\s*\/\s*(\d+)\s+of\s+(\d+)\s*(?:=.*)?$/i);
  if (!match) return null;
  const [top, bottom, whole] = match.slice(1).map(Number);
  if (bottom < 2 || top > bottom || whole > MAX_FRACTION_WHOLE || whole % bottom !== 0) return null;
  const part = (whole / bottom) * top;
  return {
    kind: "fraction",
    objects: "roti",
    steps: [
      { count: whole, label: plural(whole, "roti") },
      { count: bottom, label: `cut into ${bottom} equal parts` },
      { count: part, label: `${top} part${top === 1 ? "" : "s"} = ${plural(part, "roti")}` },
    ],
  };
}

function binaryStory(question: string): ObjectStoryScene | null {
  const match = question.match(/^(\d+)\s*([+\-xX×*])\s*(\d+)\s*(?:=.*)?$/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[3]);
  const op = match[2];
  if (op === "+") {
    if (a + b > MAX_ADD) return null;
    return {
      kind: "add",
      objects: "mango",
      steps: [
        { count: a, label: plural(a, "mango").replace("mangos", "mangoes") },
        { count: b, label: `${b} more ${b === 1 ? "mango" : "mangoes"}` },
        { count: a + b, label: `${a + b} ${a + b === 1 ? "mango" : "mangoes"} in all` },
      ],
    };
  }
  if (op === "-") {
    if (a > MAX_ADD || b > a) return null;
    return {
      kind: "subtract",
      objects: "mango",
      steps: [
        { count: a, label: `${a} ${a === 1 ? "mango" : "mangoes"}` },
        { count: b, label: `${b} taken away` },
        { count: a - b, label: `${a - b} left` },
      ],
    };
  }
  if (a > MAX_FACTOR || b > MAX_FACTOR) return null;
  return {
    kind: "multiply",
    objects: "laddoo",
    steps: [
      { count: a, label: plural(a, "row") },
      { count: b, label: `${plural(b, "laddoo")} in each row` },
      { count: a * b, label: plural(a * b, "laddoo") },
    ],
  };
}

function placeValueStory(question: string): ObjectStoryScene | null {
  if (!/place\s*value/i.test(question)) return null;
  if (/\d\.\d/.test(question)) return null;
  const numbers = question.match(/(?<![\d.])\d{2,3}(?![\d.])/g);
  if (!numbers) return null;
  const digits = numbers[numbers.length - 1].padStart(3, "0").split("").map(Number);
  return {
    kind: "place-value",
    objects: "note",
    steps: [
      { count: digits[0], label: `${digits[0]} notes of ₹100` },
      { count: digits[1], label: `${digits[1]} notes of ₹10` },
      { count: digits[2], label: `${digits[2]} coins of ₹1` },
    ],
  };
}

export function storyFor(question: string): ObjectStoryScene | null {
  const cleaned = cleanQuestion(question);
  return fractionStory(cleaned) ?? placeValueStory(cleaned) ?? binaryStory(cleaned);
}
