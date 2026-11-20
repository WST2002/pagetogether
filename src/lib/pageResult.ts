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

export type ItemStatus = "correct" | "needs-attention" | "please-check";
export type VerdictSource = "code" | "cloud" | "none";

export interface PageItem {
  question: string;
  childAnswer: string;
  status: ItemStatus;
  source: VerdictSource;
  expected?: string;
  corrected?: boolean;
}

export interface PageResult {
  subject: string;
  topic: string;
  teacherNote: string;
  homeworkDue: string;
  items: PageItem[];
  needsCloud: number[];
}

export interface CloudVerdict {
  index: number;
  correct: boolean;
  expected?: string;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function checkItem(question: string, childAnswer: string): PageItem {
  const check = checkArithmetic(question, childAnswer);
  if (!check.decidable) return { question, childAnswer, status: "please-check", source: "none" };
  return check.correct
    ? { question, childAnswer, status: "correct", source: "code" }
    : { question, childAnswer, status: "needs-attention", source: "code", expected: String(check.expected) };
}

function withCloudList(page: Omit<PageResult, "needsCloud">): PageResult {
  return {
    ...page,
    needsCloud: page.items.flatMap((item, index) => (item.source === "none" ? [index] : [])),
  };
}

export function parsePageResult(raw: string): PageResult {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(cleaned);
  } catch {
    throw new Error("Could not read the page: the model did not return JSON. Try a clearer photo or check with cloud.");
  }

  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems
    .map((item) => {
      const record = (item ?? {}) as Record<string, unknown>;
      return checkItem(text(record.question), text(record.childAnswer));
    })
    .filter((item) => item.question.length > 0);

  return withCloudList({
    subject: text(data.subject),
    topic: text(data.topic),
    teacherNote: text(data.teacherNote),
    homeworkDue: text(data.homeworkDue),
    items,
  });
}

export function applyCorrection(page: PageResult, index: number, childAnswer: string): PageResult {
  const item = page.items[index];
  if (!item) throw new Error(`No item at position ${index}`);
  const items = page.items.map((current, i) =>
    i === index ? { ...checkItem(current.question, childAnswer.trim()), corrected: true } : current,
  );
  return withCloudList({ ...page, items });
}

export function applyCloudVerdicts(page: PageResult, verdicts: CloudVerdict[]): PageResult {
  const byIndex = new Map(verdicts.map((verdict) => [verdict.index, verdict]));
  const items = page.items.map((item, index): PageItem => {
    const verdict = byIndex.get(index);
    if (!verdict || item.source === "code") return item;
    return verdict.correct
      ? { ...item, status: "correct", source: "cloud", expected: undefined }
      : { ...item, status: "needs-attention", source: "cloud", expected: verdict.expected };
  });
  return withCloudList({ ...page, items });
}
