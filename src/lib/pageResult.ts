import { checkArithmetic, formatExpected } from "./checkArithmetic";

export const PAGE_SCHEMA = {
  type: "object",
  properties: {
    readable: { type: "boolean" },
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
  required: ["readable", "subject", "topic", "items", "teacherNote"],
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
  // The judge could not tell (question incomplete, blank answer, answer belongs elsewhere): the parent checks it.
  unsure?: boolean;
}

// Models sometimes write the word for "nothing" instead of leaving a field empty.
const EMPTY = /^(?:null|undefined|n\/a)$/i;
const text = (value: unknown): string => {
  const shown = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  return EMPTY.test(shown) ? "" : shown;
};
// A note or due date of "none" means there is none; a child's answer "none" can be a real answer, so only these fields drop it.
const noteText = (value: unknown): string => (/^(?:none|no note)\.?$/i.test(text(value)) ? "" : text(value));
const squash = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// "hot - cold" with a blank answer: the child's word came after the dash. Arithmetic ("15 - 8") has no letters on the left.
function splitAtDash(question: string): { question: string; childAnswer: string } | null {
  const match = question.match(/^(.*\p{L}.*?)\s+[-–—]\s+(\p{L}[^-–—=]*)$/u);
  if (!match || match[2].trim().split(/\s+/).length > 3) return null;
  return { question: match[1].trim(), childAnswer: match[2].trim() };
}

function splitCopiedLine(question: string, childAnswer: string): { question: string; childAnswer: string } {
  const sameLine = childAnswer === "" || childAnswer === question;
  const equals = question.lastIndexOf("=");
  if (sameLine && equals < 0) return splitAtDash(question) ?? { question, childAnswer };
  if (!sameLine || equals < 0) return { question, childAnswer };
  const answer = question.slice(equals + 1).trim();
  if (!answer || /^[_?.\s]*$/.test(answer)) return { question, childAnswer };
  return { question: question.slice(0, equals).trim(), childAnswer: answer };
}

function checkItem(question: string, childAnswer: string): PageItem {
  const check = checkArithmetic(question, childAnswer);
  if (!check.decidable) return { question, childAnswer, status: "please-check", source: "none" };
  return check.correct
    ? { question, childAnswer, status: "correct", source: "code" }
    : { question, childAnswer, status: "needs-attention", source: "code", expected: formatExpected(question, childAnswer, check.expected) };
}

function withCloudList(page: Omit<PageResult, "needsCloud">): PageResult {
  return {
    ...page,
    needsCloud: page.items.flatMap((item, index) => (item.source === "none" ? [index] : [])),
  };
}

export function parsePageResult(raw: string): PageResult {
  const failure = new Error("Could not read the page: the model did not return JSON. Try a clearer photo or check with cloud.");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) throw failure;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw failure;
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw failure;

  const teacherNote = noteText(data.teacherNote);
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems
    .map((item) => {
      const record = (item ?? {}) as Record<string, unknown>;
      const split = splitCopiedLine(text(record.question), text(record.childAnswer));
      return checkItem(split.question, split.childAnswer);
    })
    // The teacher's remark belongs in the note, not in the list of questions the child answered.
    .filter((item) => item.question.length > 0 && !(teacherNote && squash(item.question) === squash(teacherNote)));

  return withCloudList({
    subject: text(data.subject),
    topic: text(data.topic),
    teacherNote,
    homeworkDue: noteText(data.homeworkDue),
    items,
  });
}

export function applyCorrection(page: PageResult, index: number, childAnswer: string, question?: string): PageResult {
  const item = page.items[index];
  if (!item) throw new Error(`No item at position ${index}`);
  const fixedQuestion = question?.trim() || item.question;
  const items = page.items.map((current, i) =>
    i === index ? { ...checkItem(fixedQuestion, childAnswer.trim()), corrected: true } : current,
  );
  return withCloudList({ ...page, items });
}

export function applyCloudVerdicts(page: PageResult, verdicts: CloudVerdict[]): PageResult {
  const byIndex = new Map(verdicts.map((verdict) => [verdict.index, verdict]));
  const items = page.items.map((item, index): PageItem => {
    const verdict = byIndex.get(index);
    if (!verdict || item.source === "code") return item;
    if (verdict.unsure) return { ...item, status: "please-check", source: "cloud", expected: undefined };
    return verdict.correct
      ? { ...item, status: "correct", source: "cloud", expected: undefined }
      : { ...item, status: "needs-attention", source: "cloud", expected: verdict.expected };
  });
  return withCloudList({ ...page, items });
}
