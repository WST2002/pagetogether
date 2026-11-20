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

const RETRYABLE = /\[(429|500|502|503|504) ?\]|high demand|overloaded|deadline expired|resource has been exhausted|no longer available|not found for api version|failed to fetch|network/i;

export function isRetryable(error: unknown): boolean {
  if (error instanceof AiError) return error.kind === "not-json" || error.kind === "timeout";
  return error instanceof Error && RETRYABLE.test(error.message);
}

interface FallbackOptions {
  retries?: number;
  delayMs?: number;
  isOnline?: () => boolean;
}

const browserOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withFallback<T>(
  models: readonly string[],
  run: (model: string) => Promise<T>,
  { retries = 1, delayMs = 800, isOnline = browserOnline }: FallbackOptions = {},
): Promise<{ value: T; model: string }> {
  if (!isOnline()) throw new AiError("offline", "You are offline: this part needs the internet. It will work when you are back online.");
  for (const model of models) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return { value: await run(model), model };
      } catch (error) {
        if (!isRetryable(error)) throw error;
        if (attempt < retries) await sleep(delayMs * (attempt + 1));
      }
    }
  }
  throw new AiError("busy", "The AI service is busy right now: please try again in a minute.");
}
