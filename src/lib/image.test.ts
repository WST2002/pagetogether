import { describe, expect, it } from "vitest";
import { fitSize, looksBlank } from "./image";

describe("fitSize", () => {
  it("shrinks a big landscape photo so the long side is 1536", () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1536, height: 1152 });
  });

  it("leaves a small photo as it is", () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("shrinks a tall portrait photo by its height", () => {
    expect(fitSize(1000, 3000)).toEqual({ width: 512, height: 1536 });
  });

  it("never makes a side zero for very thin images", () => {
    expect(fitSize(10000, 2)).toEqual({ width: 1536, height: 1 });
  });

  it("accepts a custom limit", () => {
    expect(fitSize(2000, 1000, 1000)).toEqual({ width: 1000, height: 500 });
  });
});

// A width x height grey page; mark(i) gives the grey level of pixel i.
function page(count: number, mark: (i: number) => number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i++) {
    const v = mark(i);
    rgba.set([v, v, v, 255], i * 4);
  }
  return rgba;
}

describe("looksBlank", () => {
  it("calls a plain, single-colour photo blank", () => {
    expect(looksBlank(page(10000, () => 245))).toBe(true);
  });

  it("calls soft shading and camera noise on empty paper blank", () => {
    expect(looksBlank(page(10000, (i) => 215 + (i % 100) * 0.4 + ((i * 7) % 11) - 5))).toBe(true);
  });

  it("keeps a page with a little writing (1% ink)", () => {
    expect(looksBlank(page(10000, (i) => (i % 100 === 0 ? 40 : 240)))).toBe(false);
  });

  it("keeps a page with only a few short words (0.5% ink)", () => {
    expect(looksBlank(page(10000, (i) => (i % 200 === 0 ? 60 : 235)))).toBe(false);
  });

  it("calls an empty image blank", () => {
    expect(looksBlank(new Uint8ClampedArray(0))).toBe(true);
  });
});
