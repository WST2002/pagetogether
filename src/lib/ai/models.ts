// Tried in order; a busy or retired model falls through to the next (see withFallback).
// Checked live on 20 Nov 2026: gemini-2.5-flash is closed to new projects, the 3.8 flash
// model was intermittently "high demand", the lite alias answered in about 2 seconds.
export const CLOUD_MODELS = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-flash-lite-latest"] as const;

export type InferenceSourceLabel = "on-device" | "cloud";

export function toSourceLabel(source: string | undefined): InferenceSourceLabel {
  return source === "on_device" ? "on-device" : "cloud";
}
