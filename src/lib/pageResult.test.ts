import { describe, expect, it } from "vitest";
import { PAGE_SCHEMA, applyCloudVerdicts, applyCorrection, parsePageResult } from "./pageResult";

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
    expect(page.items[0]).toMatchObject({ question: "Q1) 12 + 7 = ?", childAnswer: "19", status: "correct", source: "code" });
    expect(page.items[1]).toMatchObject({ status: "needs-attention", expected: "7", source: "code" });
  });

  it("marks non-arithmetic answers 'please-check' until the cloud judges them", () => {
    expect(parsePageResult(nanoOutput).items[2]).toMatchObject({ status: "please-check", source: "none" });
  });

  it("lists which items still need the cloud", () => {
    expect(parsePageResult(nanoOutput).needsCloud).toEqual([2]);
  });

  it("accepts JSON wrapped in a code fence", () => {
    expect(parsePageResult("```json\n" + nanoOutput + "\n```").subject).toBe("Maths");
  });

  it("fills safe defaults when fields are missing", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "3 x 4" }] }));
    expect(page).toMatchObject({ subject: "", topic: "", teacherNote: "", homeworkDue: "" });
    expect(page.items[0]).toMatchObject({ childAnswer: "", status: "needs-attention", expected: "12" });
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

describe("parsePageResult with messy model output", () => {
  it("gives the friendly error for JSON null or a list", () => {
    expect(() => parsePageResult("null")).toThrow(/could not read the page/i);
    expect(() => parsePageResult("[1,2]")).toThrow(/could not read the page/i);
  });

  it("finds the JSON even with text around it", () => {
    expect(parsePageResult("Here is the page: ```json\n" + nanoOutput + "\n``` done").subject).toBe("Maths");
  });

  it("keeps answers given as numbers", () => {
    const page = parsePageResult(JSON.stringify({ items: [{ question: "3 x 4", childAnswer: 12 }] }));
    expect(page.items[0]).toMatchObject({ childAnswer: "12", status: "correct" });
  });

  it("splits a whole line copied into both question and answer", () => {
    const page = parsePageResult(
      JSON.stringify({ items: [{ question: "प्र.1 १२ + ७ = १९", childAnswer: "प्र.1 १२ + ७ = १९" }] }),
    );
    expect(page.items[0]).toMatchObject({ question: "प्र.1 १२ + ७", childAnswer: "१९", status: "correct" });
  });
});

describe("applyCorrection", () => {
  it("re-checks a corrected answer and marks it as corrected", () => {
    const page = parsePageResult(nanoOutput);
    const fixed = applyCorrection(page, 1, "7");
    expect(fixed.items[1]).toMatchObject({ childAnswer: "7", status: "correct", corrected: true });
    expect(fixed.items[0]).toEqual(page.items[0]);
  });

  it("lets the parent fix a misread question too, and re-checks it", () => {
    const page = parsePageResult(nanoOutput);
    const fixed = applyCorrection(page, 1, "6", "15 - 9");
    expect(fixed.items[1]).toMatchObject({ question: "15 - 9", childAnswer: "6", status: "correct", corrected: true });
  });

  it("keeps the question when the parent clears it by mistake", () => {
    const page = parsePageResult(nanoOutput);
    expect(applyCorrection(page, 1, "7", "   ").items[1].question).toBe(page.items[1].question);
  });

  it("does not change the original page", () => {
    const page = parsePageResult(nanoOutput);
    applyCorrection(page, 1, "7");
    expect(page.items[1].childAnswer).toBe("6");
  });

  it("sends a corrected open answer back to the cloud list", () => {
    const page = applyCloudVerdicts(parsePageResult(nanoOutput), [{ index: 2, correct: true }]);
    const fixed = applyCorrection(page, 2, "warm");
    expect(fixed.items[2]).toMatchObject({ status: "please-check", source: "none" });
    expect(fixed.needsCloud).toEqual([2]);
  });

  it("throws for a position that does not exist", () => {
    expect(() => applyCorrection(parsePageResult(nanoOutput), 9, "1")).toThrow("No item at position 9");
  });
});

describe("applyCloudVerdicts", () => {
  it("leaves an unsure item as please-check for the parent, and does not send it to the cloud again", () => {
    const page = applyCloudVerdicts(parsePageResult(nanoOutput), [{ index: 2, correct: false, unsure: true }]);
    expect(page.items[2]).toMatchObject({ status: "please-check", source: "cloud" });
    expect(page.items[2].expected).toBeUndefined();
    expect(page.needsCloud).toEqual([]);
  });

  it("records the cloud's verdict and clears it from the cloud list", () => {
    const page = applyCloudVerdicts(parsePageResult(nanoOutput), [{ index: 2, correct: false, expected: "cold or cool" }]);
    expect(page.items[2]).toMatchObject({ status: "needs-attention", source: "cloud", expected: "cold or cool" });
    expect(page.needsCloud).toEqual([]);
  });

  it("never overrides an answer the code already checked", () => {
    const page = applyCloudVerdicts(parsePageResult(nanoOutput), [{ index: 0, correct: false }]);
    expect(page.items[0]).toMatchObject({ status: "correct", source: "code" });
  });
});

describe("answers written on the same line after a dash", () => {
  const read = (question: string, childAnswer = "") =>
    parsePageResult(JSON.stringify({ subject: "English", topic: "Opposites", teacherNote: "", items: [{ question, childAnswer }] })).items[0];

  it("splits 'word - answer' when the model left the answer blank", () => {
    expect(read("1. hot - cold")).toMatchObject({ question: "1. hot", childAnswer: "cold" });
    expect(read("up – dawn")).toMatchObject({ question: "up", childAnswer: "dawn" });
  });

  it("never splits arithmetic or a long instruction", () => {
    expect(read("15 - 8")).toMatchObject({ question: "15 - 8", childAnswer: "" });
    expect(read("Q2) 15 - 8 = ?", "6")).toMatchObject({ childAnswer: "6" });
    expect(read("Write the opposite - and use it in a full sentence of your own")).toMatchObject({ childAnswer: "" });
  });

  it("keeps the model's answer when it gave one", () => {
    expect(read("hot - cold", "cold")).toMatchObject({ question: "hot - cold", childAnswer: "cold" });
  });
});

describe("empty words from the model", () => {
  it("a note or answer the model wrote as 'null' or 'none' is treated as empty", () => {
    const page = parsePageResult(
      JSON.stringify({ subject: "English", topic: "Essay", teacherNote: "null", homeworkDue: "None", items: [{ question: "12 + 7", childAnswer: "N/A" }] }),
    );
    expect(page.teacherNote).toBe("");
    expect(page.homeworkDue).toBe("");
    expect(page.items[0].childAnswer).toBe("");
  });

  it("the teacher's remark is the note, never also a question", () => {
    const remark = "Punten kloppen niet, kijk nog eens goed";
    const page = parsePageResult(
      JSON.stringify({ subject: "Maths", topic: "Graphs", teacherNote: remark, items: [{ question: remark, childAnswer: "" }, { question: "3 + 4", childAnswer: "7" }] }),
    );
    expect(page.teacherNote).toBe(remark);
    expect(page.items.map((item) => item.question)).toEqual(["3 + 4"]);
  });
});
