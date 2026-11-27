import { describe, expect, it } from "vitest";
import { demoPage } from "./demoPage";

describe("demoPage", () => {
  it("is the Maths sample with its real marks, ready for the guide", () => {
    const page = demoPage();
    expect(page.items.map((item) => item.status)).toEqual(["correct", "needs-attention", "correct", "needs-attention", "correct"]);
    expect(page.items[3].expected).toBe("9");
    expect(page.teacherNote).toContain("Q4");
  });
});
