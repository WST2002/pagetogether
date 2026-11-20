import { describe, expect, it } from "vitest";
import { PAGE_SCHEMA, parsePageResult } from "./pageResult";

const nanoOutput = JSON.stringify({
  subject: "Maths",
  topic: "Basic Arithmetic",
  items: [
    { question: "Q1) 12 + 7 = ?", childAnswer: "19", correct: false },
    { question: "Q2) 15 - 8 = ?", childAnswer: "6", correct: true },
    { question: "Write the opposite of hot", childAnswer: "cold", correct: true },
  ],
  teacherNote: "Incomplete. Parents please check.",
});

describe("parsePageResult", () => {
  it("keeps what Nano read but replaces its right/wrong with the code check", () => {
    const page = parsePageResult(nanoOutput);
    expect(page.subject).toBe("Maths");
    expect(page.teacherNote).toBe("Incomplete. Parents please check.");
    expect(page.items[0]).toMatchObject({ question: "Q1) 12 + 7 = ?", childAnswer: "19", status: "correct" });
    expect(page.items[1]).toMatchObject({ status: "wrong", expected: "7" });
  });

  it("leaves non-arithmetic answers for the cloud to judge", () => {
    expect(parsePageResult(nanoOutput).items[2].status).toBe("needs-cloud");
  });

  it("lists which items still need the cloud", () => {
    expect(parsePageResult(nanoOutput).needsCloud).toEqual([2]);
  });

  it("accepts JSON wrapped in a code fence", () => {
    expect(parsePageResult("```json\n" + nanoOutput + "\n```").subject).toBe("Maths");
  });

  it("fills safe defaults when fields are missing", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "3 x 4" }] }));
    expect(page).toMatchObject({ subject: "", topic: "", teacherNote: "" });
    expect(page.items[0]).toMatchObject({ childAnswer: "", status: "needs-cloud" });
  });

  it("drops empty items", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "  " }, { question: "2 + 2", childAnswer: "4" }] }));
    expect(page.items).toHaveLength(1);
  });

  it("throws a clear error when the output is not JSON", () => {
    expect(() => parsePageResult("Sorry, I cannot read this")).toThrow(/could not read the page/i);
  });

  it("exposes a schema that asks only for what Nano reads well", () => {
    const itemProps = PAGE_SCHEMA.properties.items.items.properties;
    expect(Object.keys(itemProps)).toEqual(["question", "childAnswer"]);
  });
});
