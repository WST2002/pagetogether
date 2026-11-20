import { clear, get, set } from "idb-keyval";
import { isLangCode, type LangCode } from "@/i18n/languages";
import type { Explanation } from "./ai/prompts";
import type { InferenceSourceLabel } from "./ai/models";
import type { ReadMode } from "./ai/readPage";
import type { PageResult } from "./pageResult";

// Text only: there is deliberately no field for the photo.
export interface SavedPage {
  id: string;
  createdAt: number;
  page: PageResult;
  source: InferenceSourceLabel;
  explanations?: Partial<Record<LangCode, Explanation>>;
}

export interface Settings {
  lang: LangCode;
  readMode: ReadMode;
  voiceRate: number;
  childName?: string;
  chosenLanguage: boolean;
}

export const DEFAULT_SETTINGS: Settings = { lang: "en", readMode: "on-device", voiceRate: 0.9, chosenLanguage: false };
const MAX_PAGES = 30;
const PAGES_KEY = "pages";
const SETTINGS_KEY = "settings";

function textOnly(record: SavedPage): SavedPage {
  const { id, createdAt, page, source, explanations } = record;
  return explanations ? { id, createdAt, page, source, explanations } : { id, createdAt, page, source };
}

export async function listPages(): Promise<SavedPage[]> {
  const pages = (await get<SavedPage[]>(PAGES_KEY)) ?? [];
  return [...pages].sort((a, b) => b.createdAt - a.createdAt);
}

export async function savePage(record: SavedPage): Promise<void> {
  const others = (await listPages()).filter((page) => page.id !== record.id);
  const pages = [textOnly(record), ...others].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_PAGES);
  await set(PAGES_KEY, pages);
}

export async function getSettings(): Promise<Settings> {
  const stored = (await get<Partial<Settings>>(SETTINGS_KEY)) ?? {};
  const settings: Settings = {
    lang: typeof stored.lang === "string" && isLangCode(stored.lang) ? stored.lang : DEFAULT_SETTINGS.lang,
    readMode: stored.readMode === "cloud" || stored.readMode === "on-device" ? stored.readMode : DEFAULT_SETTINGS.readMode,
    voiceRate: typeof stored.voiceRate === "number" && stored.voiceRate >= 0.5 && stored.voiceRate <= 1.5 ? stored.voiceRate : DEFAULT_SETTINGS.voiceRate,
    chosenLanguage: stored.chosenLanguage === true,
  };
  const childName = typeof stored.childName === "string" ? stored.childName.trim() : "";
  return childName ? { ...settings, childName } : settings;
}

export async function saveSettings(settings: Settings): Promise<void> {
  await set(SETTINGS_KEY, settings);
}

export async function clearLocalData(): Promise<void> {
  await clear();
}
