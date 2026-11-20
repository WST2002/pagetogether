import { describe, expect, it } from "vitest";
import { fitSize } from "./image";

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
