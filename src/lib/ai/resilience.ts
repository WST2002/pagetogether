export type AiErrorKind = "not-json" | "empty" | "timeout" | "no-model" | "busy" | "offline" | "verify";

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
  deadlineMs?: number;
  hedgeAfterMs?: number;
}

type Attempt<T> = { ok: true; value: T; model: string } | { ok: false; failures: { model: string; error: unknown }[]; hedged: boolean };

// Runs one model; if it has not answered after hedgeAfterMs, starts the partner model too and takes the first success.
function attempt<T>(run: (model: string) => Promise<T>, model: string, partner: string | undefined, hedgeAfterMs: number | undefined, timeLeft: number): Promise<Attempt<T>> {
  return new Promise((resolve) => {
    const failures: { model: string; error: unknown }[] = [];
    let running = 0;
    let hedged = false;
    let settled = false;
    const finish = (outcome: Attempt<T>) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedgeTimer);
      clearTimeout(deadline);
      resolve(outcome);
    };
    const start = (name: string) => {
      running++;
      run(name).then(
        (value) => finish({ ok: true, value, model: name }),
        (error) => {
          failures.push({ model: name, error });
          running--;
          if (running === 0 && (hedged || hedgeTimer === undefined || name === model)) finish({ ok: false, failures, hedged });
        },
      );
    };
    const hedgeTimer =
      partner !== undefined && hedgeAfterMs !== undefined
        ? setTimeout(() => {
            if (settled || running === 0) return;
            hedged = true;
            start(partner);
          }, hedgeAfterMs)
        : undefined;
    const deadline = setTimeout(() => finish({ ok: false, failures: [...failures, { model, error: busyError() }], hedged }), timeLeft);
    start(model);
  });
}

const NETWORK = /failed to fetch|network/i;
// The safety check (App Check / reCAPTCHA) refused this browser: retrying will not help, the parent needs a clear next step.
const VERIFY = /app ?check|\[40[13] ?\]|unauthenticated|permission[_ ]denied/i;
const asAiError = (error: unknown): unknown =>
  error instanceof Error && !(error instanceof AiError) && VERIFY.test(error.message)
    ? new AiError("verify", "This browser could not pass the safety check: reload the page or open it in another browser.")
    : error;
const busyError = () => new AiError("busy", "The AI service is busy right now: please try again in a minute.");

const browserOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withFallback<T>(
  models: readonly string[],
  run: (model: string) => Promise<T>,
  { retries = 1, delayMs = 800, isOnline = browserOnline, exhausted = exhaustedModels, now = Date.now, deadlineMs = 60_000, hedgeAfterMs }: FallbackOptions = {},
): Promise<{ value: T; model: string }> {
  if (!isOnline()) throw new AiError("offline", "You are offline: this part needs the internet. It will work when you are back online.");
  const fresh = models.filter((model) => now() >= (exhausted.get(model) ?? 0));
  const list = fresh.length ? fresh : [...models];
  const started = Date.now();
  const left = () => deadlineMs - (Date.now() - started);
  let lastError: unknown;
  let index = 0;
  while (index < list.length) {
    const model = list[index];
    let step = 1;
    for (let tryNumber = 0; tryNumber <= retries; tryNumber++) {
      if (left() <= 0) throw busyError();
      const outcome = await attempt(run, model, tryNumber === 0 ? list[index + 1] : undefined, hedgeAfterMs, left());
      if (outcome.ok) {
        exhausted.delete(outcome.model);
        return { value: outcome.value, model: outcome.model };
      }
      let skipped = false;
      for (const { model: failed, error } of outcome.failures) {
        lastError = error;
        if (error instanceof AiError && error.kind === "busy") throw error;
        if (!isRetryable(error)) throw asAiError(error);
        if (error instanceof Error && !(error instanceof AiError) && SKIP_MODEL.test(error.message)) {
          exhausted.set(failed, now() + skipFor(error.message));
          if (failed === model) skipped = true;
        }
      }
      if (outcome.hedged) {
        step = 2;
        break;
      }
      if (skipped) break;
      if (tryNumber < retries) await sleep(Math.min(delayMs * (tryNumber + 1), Math.max(0, left())));
    }
    index += step;
  }
  if (lastError instanceof Error && NETWORK.test(lastError.message) && !(lastError instanceof AiError)) {
    throw new AiError("offline", "You are offline: this part needs the internet. It will work when you are back online.");
  }
  throw busyError();
}
