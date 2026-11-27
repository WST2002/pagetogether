import { describe, expect, it } from "vitest";
import { toSourceLabel } from "./models";
import { pageFromModelText, READ_PROMPT, readRoute } from "./route";

describe("toSourceLabel", () => {
  it("maps the SDK's inference source to the badge label", () => {
    expect(toSourceLabel("on_device")).toBe("on-device");
    expect(toSourceLabel("in_cloud")).toBe("cloud");
  });

  it("treats a missing source as cloud, the safe claim for privacy", () => {
    expect(toSourceLabel(undefined)).toBe("cloud");
  });
});

describe("readRoute", () => {
  it("reads on the device when the on-device model is ready", () => {
    expect(readRoute("available", false, "on-device")).toBe("on-device");
  });

  it("never sends the photo to the cloud without the parent's consent", () => {
    for (const status of ["unavailable", "downloadable", "downloading"] as const) {
      expect(readRoute(status, false, "on-device")).toBe("ask-consent");
    }
  });

  it("uses the cloud once the parent has agreed", () => {
    expect(readRoute("unavailable", true, "on-device")).toBe("cloud");
  });

  it("asks before the cloud even when the parent picked cloud mode in settings", () => {
    expect(readRoute("available", false, "cloud")).toBe("ask-consent");
    expect(readRoute("available", true, "cloud")).toBe("cloud");
  });
});

describe("pageFromModelText", () => {
  it("returns the checked page for good JSON", () => {
    const page = pageFromModelText(
      '{"subject":"Maths","topic":"Addition","items":[{"question":"12 + 7","childAnswer":"19"}],"teacherNote":""}',
    );
    expect(page.items[0].status).toBe("correct");
  });

  it("turns broken output into a not-json AiError", () => {
    expect(() => pageFromModelText("Sorry, I cannot read this")).toThrow(expect.objectContaining({ kind: "not-json" }));
  });

  it("never shows a page the model says it could not really read, even if it listed questions", () => {
    expect(() =>
      pageFromModelText('{"readable":false,"subject":"Maths","topic":"Addition","items":[{"question":"312 + 145","childAnswer":"457"}],"teacherNote":""}'),
    ).toThrow(expect.objectContaining({ kind: "empty" }));
  });

  it("turns a page with no questions into an empty AiError with a helpful message", () => {
    expect(() => pageFromModelText('{"subject":"","topic":"","items":[],"teacherNote":""}')).toThrow(
      expect.objectContaining({ kind: "empty", message: "No questions found on this page: try a closer, brighter photo of one page." }),
    );
  });
});

describe("READ_PROMPT", () => {
  it("asks for the answer exactly as written and forbids judging", () => {
    expect(READ_PROMPT).toMatch(/exactly as the child wrote/i);
    expect(READ_PROMPT).toMatch(/do not correct/i);
    expect(READ_PROMPT).toMatch(/JSON/);
    expect(READ_PROMPT).toMatch(/same line as the question/);
    expect(READ_PROMPT).toMatch(/crossed out/i);
  });

  it("forbids inventing questions when the page is too small, far away or blurred", () => {
    expect(READ_PROMPT).toMatch(/never invent/i);
    expect(READ_PROMPT).toMatch(/readable/);
  });
});
