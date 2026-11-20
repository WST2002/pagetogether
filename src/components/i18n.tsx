"use client";
import { createContext, useContext } from "react";
import { languageByCode, type LangCode } from "@/i18n/languages";
import { t, type MessageKey } from "@/i18n/messages";

interface I18n {
  lang: LangCode;
  voiceRate: number;
  tr: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18n>({ lang: "en", voiceRate: 0.9, tr: (key, vars) => t("en", key, vars) });

export function I18nProvider({ lang, voiceRate, children }: { lang: LangCode; voiceRate: number; children: React.ReactNode }) {
  return (
    <I18nContext.Provider value={{ lang, voiceRate, tr: (key, vars) => t(lang, key, vars) }}>
      <div lang={languageByCode(lang).bcp47} dir={languageByCode(lang).dir}>
        {children}
      </div>
    </I18nContext.Provider>
  );
}

export const useI18n = () => useContext(I18nContext);
