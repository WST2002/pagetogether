import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { parsePageResult } from "./pageResult";
import { clearLocalData, DEFAULT_SETTINGS, getSettings, listPages, savePage, saveSettings, type SavedPage } from "./store";

const page = parsePageResult('{"subject":"Maths","topic":"Addition","items":[{"question":"1 + 1","childAnswer":"2"}],"teacherNote":""}');
const record = (n: number): SavedPage => ({ id: `p${n}`, createdAt: n, page, source: "on-device" });

beforeEach(async () => {
  await clearLocalData();
});

describe("saved pages", () => {
  it("lists pages newest first", async () => {
    await savePage(record(1));
    await savePage(record(3));
    await savePage(record(2));
    expect((await listPages()).map((p) => p.id)).toEqual(["p3", "p2", "p1"]);
  });

  it("keeps only the newest 30 pages", async () => {
    for (let n = 1; n <= 31; n++) await savePage(record(n));
    const pages = await listPages();
    expect(pages).toHaveLength(30);
    expect(pages[0].id).toBe("p31");
    expect(pages.at(-1)?.id).toBe("p2");
  });

  it("updates a page saved again with the same id", async () => {
    await savePage(record(1));
    await savePage({ ...record(1), source: "cloud" });
    const pages = await listPages();
    expect(pages).toHaveLength(1);
    expect(pages[0].source).toBe("cloud");
  });

  it("never stores image data, even if a caller passes it", async () => {
    await savePage({ ...record(1), photo: "data:image/jpeg;base64,AAAA" } as SavedPage);
    expect(JSON.stringify(await listPages())).not.toContain("base64");
  });

  it("forgets everything on clear", async () => {
    await savePage(record(1));
    await saveSettings({ ...DEFAULT_SETTINGS, lang: "hi" });
    await clearLocalData();
    expect(await listPages()).toEqual([]);
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe("settings", () => {
  it("starts with English, on-device reading and normal voice speed", async () => {
    expect(await getSettings()).toEqual({ lang: "en", readMode: "on-device", voiceRate: 0.9, chosenLanguage: false });
  });

  it("saves and reads back the parent's choices", async () => {
    await saveSettings({ lang: "bho", readMode: "cloud", voiceRate: 0.7, childName: "Aarav", chosenLanguage: true });
    expect(await getSettings()).toEqual({ lang: "bho", readMode: "cloud", voiceRate: 0.7, childName: "Aarav", chosenLanguage: true });
  });

  it("ignores stored values that are no longer valid", async () => {
    await saveSettings({ lang: "xx", readMode: "magic", voiceRate: 9 } as never);
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
