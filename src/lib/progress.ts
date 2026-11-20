import type { PageResult } from "./pageResult";

// Only these five fields ever reach Firestore (firestore.rules enforces the same list).
export interface ProgressEntry {
  subject: string;
  topic: string;
  correct: number;
  total: number;
  at: number;
}

export const WEEK_MS = 7 * 86_400_000;
const WEAK_BELOW = 0.6;
const MAX_LABEL = 60;

const label = (value: string) => value.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL);

export function progressFromPage(page: PageResult, at: number): ProgressEntry | null {
  const checked = page.items.filter((item) => item.status !== "please-check");
  if (checked.length === 0) return null;
  return {
    subject: label(page.subject),
    topic: label(page.topic),
    correct: checked.filter((item) => item.status === "correct").length,
    total: checked.length,
    at,
  };
}

export function weekSummary(entries: ProgressEntry[], now: number): { strong: string[]; weak: string[] } {
  const totals = new Map<string, { name: string; correct: number; total: number }>();
  for (const entry of entries) {
    if (now - entry.at > WEEK_MS || entry.total <= 0) continue;
    const name = label(entry.topic);
    const key = name.toLowerCase();
    const current = totals.get(key) ?? { name, correct: 0, total: 0 };
    if (/[A-Z]/.test(name) && !/[A-Z]/.test(current.name)) current.name = name;
    current.correct += entry.correct;
    current.total += entry.total;
    totals.set(key, current);
  }
  const strong: string[] = [];
  const weak: string[] = [];
  for (const { name, correct, total } of totals.values()) (correct / total < WEAK_BELOW ? weak : strong).push(name);
  return { strong, weak };
}

export function parseModelList(raw: string, fallback: readonly string[]): string[] {
  try {
    const list = JSON.parse(raw);
    const models = Array.isArray(list) ? list.filter((m): m is string => typeof m === "string" && m.trim().length > 0) : [];
    return models.length ? models : [...fallback];
  } catch {
    return [...fallback];
  }
}
