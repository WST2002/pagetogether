import { describe, expect, it } from "vitest";
import { TOUR_STEPS, setTourDone, tourDone, visibleSteps } from "./tour";

// A small real key-value store with the Storage methods the tour uses.
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("visibleSteps", () => {
  it("keeps every step when every element is on the page", () => {
    expect(visibleSteps(() => true)).toEqual(TOUR_STEPS);
  });

  it("leaves out a step whose element is missing, and always keeps the greeting", () => {
    const steps = visibleSteps((selector) => selector !== '[data-tour="check"]');
    expect(steps.map((s) => s.key)).toEqual(["tour.hello", "tour.counts", "tour.fix", "tour.explain", "tour.ask"]);
  });
});

describe("tourDone / setTourDone", () => {
  it("is not done at first, done after finishing, and shows again after a reset", () => {
    const storage = memoryStorage();
    expect(tourDone(storage)).toBe(false);
    setTourDone(true, storage);
    expect(tourDone(storage)).toBe(true);
    setTourDone(false, storage);
    expect(tourDone(storage)).toBe(false);
  });

  it("treats missing or blocked storage as not done, without throwing", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(tourDone(undefined)).toBe(false);
    expect(tourDone(blocked)).toBe(false);
    expect(() => setTourDone(true, blocked)).not.toThrow();
  });

  it("does not throw when the browser blocks storage itself (cookies blocked)", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
    try {
      expect(tourDone()).toBe(false);
      expect(() => setTourDone(true)).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });
});
