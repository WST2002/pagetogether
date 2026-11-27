import { getGenerativeModel, InferenceMode } from "firebase/ai";
import type { LangCode } from "@/i18n/languages";
import { cloudModels } from "@/lib/cloudData";
import { getFirebase } from "@/lib/firebase";
import type { CloudVerdict, PageResult } from "@/lib/pageResult";
import { toSourceLabel, type InferenceSourceLabel } from "./models";
import {
  buildExplainPrompt,
  buildJudgePrompt,
  buildTeacherNotePrompt,
  cleanTeacherNote,
  isPromptEcho,
  onDeviceFriendly,
  EXPLANATION_SCHEMA,
  parseExplanation,
  requireVerdicts,
  VERDICT_SCHEMA,
  type Explanation,
} from "./prompts";
import { AiError, withFallback, withTimeout } from "./resilience";

const CLOUD_TIMEOUT_MS = 30_000;
// Most answers come in 2-5 s; if one model is slow, the next one starts alongside it (see withFallback).
const TEXT_HEDGE_MS = 8_000;

// Text-only cloud call. A bad answer from one model counts as retryable, so the next model gets a turn.
async function askCloud<T>(prompt: string, schema: object | undefined, parse: (text: string) => T): Promise<{ value: T; source: InferenceSourceLabel }> {
  const { ai } = getFirebase();
  const { value } = await withFallback(await cloudModels(), async (model) => {
    const generative = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: {
        model,
        generationConfig: schema ? { responseMimeType: "application/json", responseJsonSchema: schema as Record<string, unknown> } : undefined,
      },
    });
    const result = await withTimeout(generative.generateContent(prompt), CLOUD_TIMEOUT_MS);
    let parsed: T;
    try {
      parsed = parse(result.response.text());
    } catch (error) {
      throw new AiError("not-json", (error as Error).message);
    }
    return { value: parsed, source: toSourceLabel(result.response.inferenceSource) };
  }, { hedgeAfterMs: TEXT_HEDGE_MS });
  return value;
}

export async function explainPage(page: PageResult, lang: LangCode): Promise<{ explanation: Explanation; source: InferenceSourceLabel }> {
  const { value, source } = await askCloud(buildExplainPrompt(page, lang), EXPLANATION_SCHEMA, parseExplanation);
  return { explanation: value, source };
}

export async function judgeOpenAnswers(page: PageResult): Promise<CloudVerdict[]> {
  if (page.needsCloud.length === 0) return [];
  const { value } = await askCloud(buildJudgePrompt(page), VERDICT_SCHEMA, (text) => requireVerdicts(text, page));
  return value;
}

const ON_DEVICE_NOTE_MS = 90_000;

function noteFrom(text: string): string {
  const note = cleanTeacherNote(text);
  if (!note) throw new Error("The note came back empty");
  return note;
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

// Hybrid: online, the cloud model writes the note (best wording, a few seconds). Offline, a note in Roman
// letters is written on the phone by Gemini Nano (ONLY_ON_DEVICE), so it still works with no network.
export async function draftTeacherNote(parentWords: string, lang: LangCode, childName?: string): Promise<{ note: string; source: InferenceSourceLabel }> {
  const words = parentWords.trim();
  if (!words) throw new Error("Write or say a few words for the teacher first.");
  const prompt = buildTeacherNotePrompt(words, lang, childName?.trim() || undefined);
  if (isOffline() && onDeviceFriendly(words)) {
    const { ai } = getFirebase();
    const onDevice = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE });
    try {
      const result = await withTimeout(onDevice.generateContent(prompt), ON_DEVICE_NOTE_MS);
      const text = result.response.text();
      if (isPromptEcho(text, prompt)) throw new Error("The on-device model only repeated the request");
      return { note: noteFrom(text), source: toSourceLabel(result.response.inferenceSource) };
    } catch {
      throw new AiError("offline", "You are offline: this part needs the internet. It will work when you are back online.");
    }
  }
  const { value, source } = await askCloud(prompt, undefined, noteFrom);
  return { note: value, source };
}
