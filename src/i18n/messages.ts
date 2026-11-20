import type { LangCode } from "./languages";
import en from "./messages/en.json";
import { makeTranslator, type Messages } from "./t";

export type MessageKey = keyof typeof en;

const loaded: Messages = { en };
const translate = makeTranslator(loaded);

// Each language is its own chunk, so a parent downloads only the language they use.
export async function loadMessages(lang: LangCode): Promise<void> {
  if (loaded[lang]) return;
  const messages: { default: Record<string, string> } = await import(`./messages/${lang}.json`);
  loaded[lang] = messages.default;
}

export function t(lang: LangCode, key: MessageKey, vars?: Record<string, string | number>): string {
  const text = vars ? Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])) : undefined;
  return translate(lang, key, text);
}
