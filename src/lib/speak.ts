import { languageByCode, type LangCode } from "@/i18n/languages";

export interface VoiceInfo {
  lang: string;
  name: string;
}

export function pickVoice(voices: VoiceInfo[], bcp47: string): string | null {
  const wanted = bcp47.toLowerCase();
  const primary = wanted.split("-")[0];
  const exact = voices.find((voice) => voice.lang.toLowerCase() === wanted);
  if (exact) return exact.name;
  const sameLanguage = voices.find((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === primary);
  return sameLanguage ? sameLanguage.name : null;
}

export function speak(text: string, lang: LangCode, rate = 0.95): Promise<"spoken" | "no-voice"> {
  if (typeof speechSynthesis === "undefined") return Promise.resolve("no-voice");
  const { bcp47 } = languageByCode(lang);
  const voices = speechSynthesis.getVoices();
  const name = pickVoice(voices, bcp47);
  if (!name) return Promise.resolve("no-voice");
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voices.find((voice) => voice.name === name) ?? null;
    utterance.lang = bcp47;
    utterance.rate = rate;
    utterance.onend = () => resolve("spoken");
    utterance.onerror = () => resolve("no-voice");
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  });
}
