import { getGenerativeModel, InferenceMode } from "firebase/ai";
import { cloudModels } from "@/lib/cloudData";
import { getFirebase } from "@/lib/firebase";
import { PAGE_SCHEMA, parsePageResult, type PageResult } from "@/lib/pageResult";
import { CLOUD_MODELS, toSourceLabel, type InferenceSourceLabel } from "./models";
import { AiError, withFallback, withTimeout } from "./resilience";

export { toSourceLabel };

export const READ_PROMPT = `You are reading a photo of a child's school notebook or worksheet page.
List every question or exercise on the page and the child's answer exactly as the child wrote it, even if it looks wrong.
Do not correct, judge or solve anything. If an answer is blank, use an empty string.
Also give the subject, the topic, any note the teacher wrote (often in red ink), and the homework due date if one is written.
Reply with JSON only, matching the given schema. Use English for subject and topic.`;

export type NanoStatus = "available" | "downloadable" | "downloading" | "unavailable";
export type ReadMode = "on-device" | "cloud";
export type ReadRoute = ReadMode | "ask-consent";

export function readRoute(status: NanoStatus, consentGiven: boolean, preferred: ReadMode): ReadRoute {
  if (preferred === "on-device" && status === "available") return "on-device";
  return consentGiven ? "cloud" : "ask-consent";
}

export function pageFromModelText(text: string): PageResult {
  let page: PageResult;
  try {
    page = parsePageResult(text);
  } catch (error) {
    throw new AiError("not-json", (error as Error).message);
  }
  if (page.items.length === 0) throw new AiError("empty", "No questions found on this page: try a closer, brighter photo of one page.");
  return page;
}

interface LanguageModelApi {
  availability(options: object): Promise<string>;
}

export async function nanoStatus(): Promise<NanoStatus> {
  const api = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
  if (!api) return "unavailable";
  try {
    const status = await api.availability({ expectedInputs: [{ type: "image" }, { type: "text" }] });
    return status === "available" || status === "downloadable" || status === "downloading" ? status : "unavailable";
  } catch {
    return "unavailable";
  }
}

const ON_DEVICE_TIMEOUT_MS = 180_000;
const CLOUD_TIMEOUT_MS = 30_000;

export async function readPage(
  image: { base64: string; mimeType: string },
  mode: ReadMode,
): Promise<{ page: PageResult; source: InferenceSourceLabel; ms: number }> {
  const { ai } = getFirebase();
  const started = Date.now();
  const parts = [{ text: READ_PROMPT }, { inlineData: { mimeType: image.mimeType, data: image.base64 } }];

  const run = async (model: string, inferenceMode: InferenceMode) => {
    const generative = getGenerativeModel(ai, {
      mode: inferenceMode,
      inCloudParams: {
        model,
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: PAGE_SCHEMA as unknown as Record<string, unknown> },
      },
      onDeviceParams: {
        createOptions: { expectedInputs: [{ type: "image" }, { type: "text" }] },
        promptOptions: { responseConstraint: PAGE_SCHEMA },
      },
    });
    const result = await generative.generateContent(parts);
    return { page: pageFromModelText(result.response.text()), source: toSourceLabel(result.response.inferenceSource) };
  };

  if (mode === "on-device") {
    try {
      const { page, source } = await withTimeout(run(CLOUD_MODELS[0], InferenceMode.ONLY_ON_DEVICE), ON_DEVICE_TIMEOUT_MS);
      return { page, source, ms: Date.now() - started };
    } catch (error) {
      if (error instanceof AiError) throw error;
      throw new AiError("no-model", "The on-device model could not read this page. You can check it with the cloud instead.");
    }
  }

  const { value } = await withFallback(await cloudModels(), (model) => withTimeout(run(model, InferenceMode.ONLY_IN_CLOUD), CLOUD_TIMEOUT_MS));
  return { ...value, ms: Date.now() - started };
}
