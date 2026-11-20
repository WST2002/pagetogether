// Tried in order; a busy, used-up or retired model falls through to the next (see withFallback).
// Each model has its own free daily quota, so the chain also adds capacity.
// Measured 20 Nov 2026 on the demo pages: 3.5-flash-lite read both pages right in ~3 s;
// 3.1-flash-lite right in 3-8 s; 3.6-flash right but 10-30 s; the lite alias misread a Hindi
// vowel sign, so it is last. gemini-3.8-flash allows only 20 requests a day on the free tier,
// and gemini-2.5-flash(-lite) are closed to new projects, so they are not used.
export const CLOUD_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-flash-lite-latest"] as const;

export type InferenceSourceLabel = "on-device" | "cloud";

export function toSourceLabel(source: string | undefined): InferenceSourceLabel {
  return source === "on_device" ? "on-device" : "cloud";
}
