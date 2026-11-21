import { languageByCode, type LangCode } from "@/i18n/languages";

export interface VoiceInfo {
  lang: string;
  name: string;
}

const VOICE_FALLBACK: Record<string, string> = { bho: "hi-IN", mai: "hi-IN", prs: "fa-IR", ht: "fr-FR" };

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

const SCRIPT_LANGS: [RegExp, LangCode][] = (
  [
    ["Devanagari", "hi"], ["Bengali", "bn"], ["Gurmukhi", "pa"], ["Gujarati", "gu"], ["Oriya", "or"], ["Tamil", "ta"],
    ["Telugu", "te"], ["Kannada", "kn"], ["Malayalam", "ml"], ["Arabic", "ur"], ["Meetei_Mayek", "mni"], ["Ol_Chiki", "sat"],
  ] as const
).map(([script, lang]) => [new RegExp(String.raw`\p{Script=${script}}`, "u"), lang]);

// A teacher's note can be in any script; read it with a voice for that script.
export function langForScript(text: string): LangCode {
  return SCRIPT_LANGS.find(([pattern]) => pattern.test(text))?.[1] ?? "en";
}

const MAX_CHUNK = 180;

export function splitForSpeech(text: string): string[] {
  const sentences = text.trim() ? text.trim().split(/(?<=[.!?।|])\s+/) : [];
  const chunks: string[] = [];
  for (const raw of sentences) {
    let sentence = raw.trim();
    while (sentence.length > MAX_CHUNK) {
      const window = sentence.slice(0, MAX_CHUNK);
      const cut = Math.max(window.lastIndexOf(","), window.lastIndexOf(" "));
      const at = cut > 0 ? cut : MAX_CHUNK;
      chunks.push(sentence.slice(0, at).trim());
      sentence = sentence.slice(at).replace(/^[,\s]+/, "");
    }
    if (sentence) chunks.push(sentence);
  }
  return chunks;
}

export type SpeakResult = "spoken" | "stopped" | "no-voice";

export function stopSpeaking(): void {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export async function speak(text: string, lang: LangCode, rate = 0.95): Promise<SpeakResult> {
  if (typeof speechSynthesis === "undefined") return "no-voice";
  const { bcp47 } = languageByCode(lang);
  const voices = await loadVoices();
  const name = pickVoice(voices, bcp47);
  if (!name) return "no-voice";
  const voice = voices.find((v) => v.name === name) ?? null;
  speechSynthesis.cancel();
  for (const chunk of splitForSpeech(text)) {
    const result = await new Promise<SpeakResult>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.voice = voice;
      utterance.lang = voice?.lang ?? bcp47;
      utterance.rate = rate;
      utterance.onend = () => resolve("spoken");
      utterance.onerror = (event) => resolve(event.error === "interrupted" || event.error === "canceled" ? "stopped" : "no-voice");
      speechSynthesis.speak(utterance);
    });
    if (result !== "spoken") return result;
  }
  return "spoken";
}
