import { getGenerativeModel, InferenceMode } from "firebase/ai";
import { cloudModels } from "@/lib/cloudData";
import { getFirebase } from "@/lib/firebase";
import { PAGE_SCHEMA, type PageResult } from "@/lib/pageResult";
import { looksUnreliable } from "@/lib/readQuality";
import { CLOUD_MODELS, toSourceLabel, type InferenceSourceLabel } from "./models";
import { AiError, withFallback, withTimeout } from "./resilience";
import { pageFromModelText, READ_PROMPT, type ReadMode } from "./route";

const ON_DEVICE_TIMEOUT_MS = 180_000;
const CLOUD_TIMEOUT_MS = 30_000;
// A page usually reads in 3-8 s; a slow model gets a partner after this long.
const READ_HEDGE_MS = 12_000;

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
      // A muddled on-device read is never shown as the page: the parent is offered the cloud instead.
      if (looksUnreliable(page)) throw new AiError("no-model", "The on-device read of this page was not clear. You can check it with the cloud instead.");
      return { page, source, ms: Date.now() - started };
    } catch (error) {
      if (error instanceof AiError) throw error;
      throw new AiError("no-model", "The on-device model could not read this page. You can check it with the cloud instead.");
    }
  }

  const { value } = await withFallback(await cloudModels(), (model) => withTimeout(run(model, InferenceMode.ONLY_IN_CLOUD), CLOUD_TIMEOUT_MS), {
    hedgeAfterMs: READ_HEDGE_MS,
  });
  return { ...value, ms: Date.now() - started };
}

// Starts Chrome's one-time on-device model download; must run from a tap (Chrome requires a user gesture).
export async function prepareDeviceModel(onProgress: (fraction: number) => void): Promise<void> {
  const { ai } = getFirebase();
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: { expectedInputs: [{ type: "image" }, { type: "text" }] } },
  });
  await model.initializeDeviceModel(onProgress);
}
