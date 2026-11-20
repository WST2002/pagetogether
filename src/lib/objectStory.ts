import type { MessageKey } from "@/i18n/messages";
import { cleanQuestion } from "./checkArithmetic";
import type { PageResult } from "./pageResult";

export type StoryKind = "fraction" | "add" | "subtract" | "multiply" | "place-value";
export type StoryObject = "roti" | "mango" | "laddoo" | "note";

export interface StoryStep {
  count: number;
  key: MessageKey;
  vars: Record<string, number>;
}

export interface ObjectStoryScene {
  kind: StoryKind;
  objects: StoryObject;
  steps: StoryStep[];
}

const MAX_ADD = 20;
const MAX_FACTOR = 10;
const MAX_FRACTION_WHOLE = 24;

const step = (count: number, key: MessageKey, extra: Record<string, number> = {}): StoryStep => ({ count, key, vars: { n: count, ...extra } });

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
      step(whole, "story.fraction.whole"),
      step(bottom, "story.fraction.split"),
      step(part, "story.fraction.take", { a: top }),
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
        step(a, "story.add.start"),
        step(b, "story.add.more"),
        step(a + b, "story.add.total"),
      ],
    };
  }
  if (op === "-") {
    if (a > MAX_ADD || b > a) return null;
    return {
      kind: "subtract",
      objects: "mango",
      steps: [
        step(a, "story.subtract.start"),
        step(b, "story.subtract.away"),
        step(a - b, "story.subtract.left"),
      ],
    };
  }
  if (a > MAX_FACTOR || b > MAX_FACTOR) return null;
  return {
    kind: "multiply",
    objects: "laddoo",
    steps: [
      step(a, "story.multiply.rows"),
      step(b, "story.multiply.each"),
      step(a * b, "story.multiply.total"),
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
      step(digits[0], "story.place.hundreds"),
      step(digits[1], "story.place.tens"),
      step(digits[2], "story.place.ones"),
    ],
  };
}

export function storyFor(question: string): ObjectStoryScene | null {
  const cleaned = cleanQuestion(question);
  return fractionStory(cleaned) ?? placeValueStory(cleaned) ?? binaryStory(cleaned);
}

const TOPIC_KINDS: [RegExp, StoryKind][] = [
  [/fraction|भिन्न/i, "fraction"],
  [/place\s*value|स्थानीय मान/i, "place-value"],
  [/multipl|times|table|गुणा|पहाड़ा/i, "multiply"],
  [/subtract|minus|घटा/i, "subtract"],
  [/addition|add|sum|जोड़/i, "add"],
];

export function pickStory(page: PageResult): { scene: ObjectStoryScene; question: string } | null {
  const candidates = page.items.flatMap((item) => {
    const scene = storyFor(item.question);
    return scene ? [{ scene, question: item.question, wrong: item.status === "needs-attention" }] : [];
  });
  const topicKind = TOPIC_KINDS.find(([pattern]) => pattern.test(`${page.topic} ${page.subject}`))?.[1];
  const onTopic = candidates.filter((c) => c.scene.kind === topicKind);
  const chosen = onTopic.find((c) => c.wrong) ?? onTopic[0] ?? candidates.find((c) => c.wrong) ?? candidates[0];
  return chosen ? { scene: chosen.scene, question: cleanQuestion(chosen.question).replace(/\s*=\s*[_?.\s]*$/, "") } : null;
}
