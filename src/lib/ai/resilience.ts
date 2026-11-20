export type AiErrorKind = "not-json" | "empty" | "timeout" | "no-model" | "busy" | "offline";

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AiError("timeout", `The AI took longer than ${Math.round(ms / 1000)} seconds: please try again.`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

const RETRYABLE = /\[(404|429|500|502|503|504) ?\]|high demand|overloaded|deadline expired|resource has been exhausted|quota|no longer available|not found for api version|failed to fetch|network/i;

export function isRetryable(error: unknown): boolean {
  if (error instanceof AiError) return error.kind === "not-json" || error.kind === "timeout";
  return error instanceof Error && RETRYABLE.test(error.message);
}

// Quota used up or model retired: retrying the same model is pointless, so move on and remember it.
const SKIP_MODEL = /\[(429|404) ?\]|quota|resource has been exhausted|no longer available|not found for api version/i;
const SKIP_FOR_MS = 10 * 60_000;
const MIN_SKIP_MS = 30_000;

// A per-minute limit says how long to wait ("retryDelay":"29s"); a daily limit or a retired model does not.
function skipFor(message: string): number {
  const seconds = Number(message.match(/retryDelay\W+(\d+(?:\.\d+)?)s/)?.[1]);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(Math.max(seconds * 1000, MIN_SKIP_MS), SKIP_FOR_MS) : SKIP_FOR_MS;
}
const exhaustedModels = new Map<string, number>();

interface FallbackOptions {
  retries?: number;
  delayMs?: number;
  isOnline?: () => boolean;
  exhausted?: Map<string, number>;
  now?: () => number;
}

const browserOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withFallback<T>(
  models: readonly string[],
  run: (model: string) => Promise<T>,
  { retries = 1, delayMs = 800, isOnline = browserOnline, exhausted = exhaustedModels, now = Date.now }: FallbackOptions = {},
): Promise<{ value: T; model: string }> {
  if (!isOnline()) throw new AiError("offline", "You are offline: this part needs the internet. It will work when you are back online.");
  const fresh = models.filter((model) => now() >= (exhausted.get(model) ?? 0));
  for (const model of fresh.length ? fresh : models) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const value = await run(model);
        exhausted.delete(model);
        return { value, model };
      } catch (error) {
        if (!isRetryable(error)) throw error;
        if (error instanceof Error && !(error instanceof AiError) && SKIP_MODEL.test(error.message)) {
          exhausted.set(model, now() + skipFor(error.message));
          break;
        }
        if (attempt < retries) await sleep(delayMs * (attempt + 1));
      }
    }
  }
  throw new AiError("busy", "The AI service is busy right now: please try again in a minute.");
}
