import type { LangCode } from "./languages";

export type Messages = Record<LangCode, Record<string, string>>;

export function makeTranslator(messages: Messages) {
  return function t(lang: LangCode, key: string, vars: Record<string, string> = {}): string {
    const template = messages[lang]?.[key] ?? messages.en?.[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (whole, name: string) => vars[name] ?? whole);
  };
}
