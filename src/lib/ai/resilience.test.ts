import { describe, expect, it } from "vitest";
import { AiError, isRetryable, withFallback, withTimeout } from "./resilience";

const fail = (message: string) => () => Promise.reject(new Error(message));

describe("withTimeout", () => {
  it("passes the value through when the work finishes in time", async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });

  it("rejects with a timeout AiError when the work is too slow", async () => {
    const slow = new Promise((resolve) => setTimeout(resolve, 200));
    await expect(withTimeout(slow, 20)).rejects.toMatchObject({ kind: "timeout" });
  });
});

describe("isRetryable", () => {
  it.each([
    "[503 ] Deadline expired before operation could complete.",
    "[500 ] This model is currently experiencing high demand.",
    "[404 ] This model models/gemini-2.5-flash is no longer available to new users.",
    "[404 ] models/x is not found for API version v1main",
    "[429 ] Resource has been exhausted",
    "Failed to fetch",
    "[503] Service unavailable",
  ])("retries on a busy or missing model: %s", (message) => {
    expect(isRetryable(new Error(message))).toBe(true);
  });

  it("retries with another model when the answer was unusable or too slow", () => {
    expect(isRetryable(new AiError("not-json", "bad"))).toBe(true);
    expect(isRetryable(new AiError("timeout", "slow"))).toBe(true);
    expect(isRetryable(new AiError("offline", "offline"))).toBe(false);
    expect(isRetryable(new AiError("empty", "nothing on the page"))).toBe(false);
  });

  it.each(["[403 ] Firebase App Check token is invalid.", "Could not read the page: no JSON object found", "[400 ] Invalid argument"])(
    "does not retry a request that will fail again: %s",
    (message) => {
      expect(isRetryable(new Error(message))).toBe(false);
    },
  );
});

describe("withFallback", () => {
  const opts = () => ({ delayMs: 0, isOnline: () => true, exhausted: new Map<string, number>() });

  it("moves to the next model when one is busy, and reports which model answered", async () => {
    const tried: string[] = [];
    const result = await withFallback(
      ["a", "b", "c"],
      (model) => {
        tried.push(model);
        return model === "b" ? Promise.resolve("ok") : Promise.reject(new Error("[503 ] high demand"));
      },
      { ...opts(), retries: 0 },
    );
    expect(result).toEqual({ value: "ok", model: "b" });
    expect(tried).toEqual(["a", "b"]);
  });

  it("retries the same model before moving on", async () => {
    let calls = 0;
    const result = await withFallback(
      ["a"],
      () => (++calls === 1 ? Promise.reject(new Error("[500 ] high demand")) : Promise.resolve("ok")),
      { ...opts(), retries: 1 },
    );
    expect(result.value).toBe("ok");
    expect(calls).toBe(2);
  });

  it("skips straight to the next model when a daily quota is used up", async () => {
    const tried: string[] = [];
    const result = await withFallback(
      ["a", "b"],
      (model) => {
        tried.push(model);
        return model === "a" ? Promise.reject(new Error("[429 ] You exceeded your current quota")) : Promise.resolve("ok");
      },
      { ...opts(), retries: 2 },
    );
    expect(result.model).toBe("b");
    expect(tried).toEqual(["a", "b"]);
  });

  it("remembers a model whose quota is used up and skips it on the next call", async () => {
    const tried: string[] = [];
    const memory = new Map<string, number>();
    const run = (model: string) => {
      tried.push(model);
      return model === "a" ? Promise.reject(new Error("[429 ] quota")) : Promise.resolve(model);
    };
    await withFallback(["a", "b"], run, { ...opts(), retries: 0, exhausted: memory, now: () => 1000 });
    await withFallback(["a", "b"], run, { ...opts(), retries: 0, exhausted: memory, now: () => 2000 });
    expect(tried).toEqual(["a", "b", "b"]);
  });

  it("uses Google's retry delay for a per-minute limit instead of skipping for ten minutes", async () => {
    const memory = new Map<string, number>();
    const tried: string[] = [];
    const busyOnce = (model: string) =>
      tried.push(model) && tried.length === 1
        ? Promise.reject(new Error('[429 ] quota "retryDelay":"29s"'))
        : Promise.resolve(model);
    await withFallback(["a", "b"], busyOnce, { ...opts(), retries: 0, exhausted: memory, now: () => 0 });
    await withFallback(["a", "b"], busyOnce, { ...opts(), retries: 0, exhausted: memory, now: () => 31_000 });
    expect(tried).toEqual(["a", "b", "a"]);
  });

  it("tries a used-up model again after ten minutes", async () => {
    const memory = new Map<string, number>([["a", 10 * 60_000]]);
    const tried: string[] = [];
    await withFallback(["a"], (model) => (tried.push(model), Promise.resolve("ok")), { ...opts(), exhausted: memory, now: () => 10 * 60_000 + 1 });
    expect(tried).toEqual(["a"]);
  });

  it("stops at once on an error that will not go away", async () => {
    const tried: string[] = [];
    await expect(
      withFallback(["a", "b"], (model) => {
        tried.push(model);
        return Promise.reject(new Error("[400 ] Invalid argument: bad request"));
      }, opts()),
    ).rejects.toThrow("Invalid argument");
    expect(tried).toEqual(["a"]);
  });

  it("gives a friendly busy error when every model fails", async () => {
    await expect(withFallback(["a", "b"], fail("[503 ] high demand"), { ...opts(), retries: 0 })).rejects.toMatchObject({
      kind: "busy",
      message: "The AI service is busy right now: please try again in a minute.",
    });
  });

  it("does not call the cloud at all when the device is offline", async () => {
    let called = false;
    const run = () => {
      called = true;
      return Promise.resolve("x");
    };
    await expect(withFallback(["a"], run, { delayMs: 0, isOnline: () => false })).rejects.toMatchObject({ kind: "offline" });
    expect(called).toBe(false);
  });

  it("gives up after the overall deadline instead of spinning for minutes", async () => {
    const slow = () => new Promise<never>((_, reject) => setTimeout(() => reject(new AiError("timeout", "slow")), 30));
    const started = Date.now();
    const error = await withFallback(["a", "b", "c", "d"], slow, { ...opts(), retries: 1, deadlineMs: 80 }).catch((e) => e);
    expect(error).toMatchObject({ kind: "busy" });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("reports offline when the network drops during the attempts", async () => {
    await expect(withFallback(["a", "b"], fail("Failed to fetch"), { ...opts(), retries: 0 })).rejects.toMatchObject({ kind: "offline" });
  });

  it("cuts off a request that never answers when the deadline passes", async () => {
    const started = Date.now();
    const error = await withFallback(["a"], () => new Promise<never>(() => undefined), { ...opts(), deadlineMs: 60 }).catch((e) => e);
    expect(error).toMatchObject({ kind: "busy" });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("waits at least 30 seconds and at most 10 minutes, whatever delay Google asks for", async () => {
    const memory = new Map<string, number>();
    const quota = (delay: string) => () => Promise.reject(new Error(`[429 ] quota "retryDelay":"${delay}"`));
    await withFallback(["short", "x"], (m) => (m === "short" ? quota("2.5s")() : Promise.resolve(m)), { ...opts(), retries: 0, exhausted: memory, now: () => 0 });
    await withFallback(["long", "x"], (m) => (m === "long" ? quota("90000s")() : Promise.resolve(m)), { ...opts(), retries: 0, exhausted: memory, now: () => 0 });
    expect(memory.get("short")).toBe(30_000);
    expect(memory.get("long")).toBe(10 * 60_000);
  });

  it("forgets a skipped model once it answers again", async () => {
    const memory = new Map<string, number>([["a", 5]]);
    await withFallback(["a"], () => Promise.resolve("ok"), { ...opts(), exhausted: memory, now: () => 5 });
    expect(memory.has("a")).toBe(false);
  });

  it("starts the next model too when the first is slow, and takes whichever answers first", async () => {
    const started = Date.now();
    const calls: string[] = [];
    const result = await withFallback(
      ["slow", "fast", "never"],
      (model) => {
        calls.push(model);
        return new Promise((resolve) => setTimeout(() => resolve(model), model === "slow" ? 400 : 20));
      },
      { ...opts(), hedgeAfterMs: 50 },
    );
    expect(result).toEqual({ value: "fast", model: "fast" });
    expect(calls).toEqual(["slow", "fast"]);
    expect(Date.now() - started).toBeLessThan(300);
  });

  it("does not start a second model when the first answers in time", async () => {
    const calls: string[] = [];
    await withFallback(["a", "b"], (model) => (calls.push(model), Promise.resolve(model)), { ...opts(), hedgeAfterMs: 50 });
    expect(calls).toEqual(["a"]);
  });

  it("keeps going down the list when both hedged models fail", async () => {
    const result = await withFallback(
      ["a", "b", "c"],
      (model) => (model === "c" ? Promise.resolve("c") : new Promise((_, reject) => setTimeout(() => reject(new Error("[503 ] high demand")), 80))),
      { ...opts(), retries: 0, hedgeAfterMs: 20 },
    );
    expect(result.model).toBe("c");
  });

  it("turns a failed safety check (App Check) into a clear verify error, without retrying", async () => {
    const tried: string[] = [];
    const error = await withFallback(["a", "b"], (model) => {
      tried.push(model);
      return Promise.reject(new Error("[401 ] Unable to obtain a valid App Check token"));
    }, opts()).catch((e) => e);
    expect(error).toMatchObject({ kind: "verify" });
    expect(tried).toEqual(["a"]);
  });

  it("is an AiError so screens can tell the kinds apart", async () => {
    const error = await withFallback(["a"], fail("[503 ] high demand"), { ...opts(), retries: 0 }).catch((e) => e);
    expect(error).toBeInstanceOf(AiError);
  });
});
