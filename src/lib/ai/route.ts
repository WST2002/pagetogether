import { parsePageResult, type PageResult } from "@/lib/pageResult";
import { AiError } from "./resilience";

export const READ_PROMPT = `You are reading a photo of a child's school notebook or worksheet page.
List every question or exercise on the page and the child's answer exactly as the child wrote it, even if it looks wrong.
Do not correct, judge or solve anything. If an answer is blank, use an empty string.
If the child crossed out an answer and wrote another one, give only the answer that is not crossed out.
When the child wrote the answer on the same line as the question (after =, a dash or a colon), put only the child's part in childAnswer and the printed part in question.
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
