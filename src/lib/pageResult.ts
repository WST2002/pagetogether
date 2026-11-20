import { checkArithmetic } from "./checkArithmetic";

export const PAGE_SCHEMA = {
  type: "object",
  properties: {
    subject: { type: "string" },
    topic: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          childAnswer: { type: "string" },
        },
        required: ["question", "childAnswer"],
      },
    },
    teacherNote: { type: "string" },
    homeworkDue: { type: "string" },
  },
  required: ["subject", "topic", "items", "teacherNote"],
} as const;

export type ItemStatus = "correct" | "wrong" | "needs-cloud";

export interface PageItem {
  question: string;
  childAnswer: string;
  status: ItemStatus;
  expected?: string;
}

export interface PageResult {
  subject: string;
  topic: string;
  teacherNote: string;
  homeworkDue: string;
  items: PageItem[];
  needsCloud: number[];
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function parsePageResult(raw: string): PageResult {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(cleaned);
  } catch {
    throw new Error("Could not read the page: the model did not return JSON. Try a clearer photo or check with cloud.");
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: PageItem[] = rawItems
    .map((item) => {
      const record = (item ?? {}) as Record<string, unknown>;
      const question = text(record.question);
      const childAnswer = text(record.childAnswer);
      const check = checkArithmetic(question, childAnswer);
      if (!check.decidable) return { question, childAnswer, status: "needs-cloud" as const };
      return check.correct
        ? { question, childAnswer, status: "correct" as const }
        : { question, childAnswer, status: "wrong" as const, expected: String(check.expected) };
    })
    .filter((item) => item.question.length > 0);

  return {
    subject: text(data.subject),
    topic: text(data.topic),
    teacherNote: text(data.teacherNote),
    homeworkDue: text(data.homeworkDue),
    items,
    needsCloud: items.flatMap((item, index) => (item.status === "needs-cloud" ? [index] : [])),
  };
}
