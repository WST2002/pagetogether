import { languageByCode, type LangCode } from "@/i18n/languages";

export interface VoiceInfo {
  lang: string;
  name: string;
}

const VOICE_FALLBACK: Record<string, string> = { bho: "hi-IN", mai: "hi-IN" };

const tag = (lang: string) => lang.toLowerCase().replace(/_/g, "-");

function findVoice(voices: VoiceInfo[], bcp47: string): string | null {
  const wanted = tag(bcp47);
  const primary = wanted.split("-")[0];
  const exact = voices.find((voice) => tag(voice.lang) === wanted);
  if (exact) return exact.name;
  const sameLanguage = voices.find((voice) => tag(voice.lang).split("-")[0] === primary);
  return sameLanguage ? sameLanguage.name : null;
}

export function pickVoice(voices: VoiceInfo[], bcp47: string): string | null {
  const direct = findVoice(voices, bcp47);
  if (direct) return direct;
  const fallback = VOICE_FALLBACK[tag(bcp47).split("-")[0]];
  return fallback ? findVoice(voices, fallback) : null;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const ready = speechSynthesis.getVoices();
  if (ready.length) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
}

export async function speak(text: string, lang: LangCode, rate = 0.95): Promise<"spoken" | "no-voice"> {
  if (typeof speechSynthesis === "undefined") return "no-voice";
  const { bcp47 } = languageByCode(lang);
  const voices = await loadVoices();
  const name = pickVoice(voices, bcp47);
  if (!name) return "no-voice";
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
