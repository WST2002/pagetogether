import { describe, expect, it } from "vitest";
import { LANGUAGES, LANG_CODES, isLangCode, languageByCode, matchesLanguage } from "./languages";
import { makeTranslator } from "./t";
import { pickVoice } from "../lib/speak";

describe("LANGUAGES", () => {
  it("has English, the 22 scheduled languages, Bhojpuri and 10 languages of the countries with the lowest adult literacy", () => {
    expect(LANGUAGES).toHaveLength(34);
    expect(LANGUAGES.slice(24).map((l) => l.code)).toEqual(["fr", "ar", "pt", "es", "ps", "prs", "am", "so", "ha", "ht"]);
    expect(LANGUAGES.slice(0, 5).map((l) => l.code)).toEqual(["en", "hi", "bho", "bn", "ta"]);
  });

  it("marks Urdu, Kashmiri, Sindhi, Arabic, Pashto and Dari as right-to-left", () => {
    const rtl = LANGUAGES.filter((l) => l.dir === "rtl").map((l) => l.code).sort();
    expect(rtl).toEqual(["ar", "ks", "prs", "ps", "sd", "ur"]);
  });

  it("has unique codes and a native name for every language", () => {
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(34);
    expect(LANGUAGES.every((l) => l.native.length > 0 && l.english.length > 0)).toBe(true);
  });

  it("lists the same codes as LANG_CODES", () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual([...LANG_CODES]);
    expect(isLangCode("bho")).toBe(true);
    expect(isLangCode("xx")).toBe(false);
  });

  it("finds a language by code and falls back to English", () => {
    expect(languageByCode("bho").english).toBe("Bhojpuri");
    expect(languageByCode("xx").code).toBe("en");
  });
});

describe("makeTranslator", () => {
  const messages = {
    en: { "home.takePhoto": "Take a photo of the page", "result.items": "{count} answers found" },
    hi: { "home.takePhoto": "कॉपी के पन्ने की फोटो लीजिए" },
  };
  const t = makeTranslator(messages);

  it("returns the text in the chosen language", () => {
    expect(t("hi", "home.takePhoto")).toBe("कॉपी के पन्ने की फोटो लीजिए");
  });

  it("falls back to English when a text is missing", () => {
    expect(t("sat", "home.takePhoto")).toBe("Take a photo of the page");
    expect(t("hi", "result.items", { count: "3" })).toBe("3 answers found");
  });

  it("fills in values", () => {
    expect(t("en", "result.items", { count: "4" })).toBe("4 answers found");
  });

  it("never prints object internals for odd placeholders", () => {
    const tt = makeTranslator({ en: { k: "Hello {constructor}" } });
    expect(tt("en", "k")).toBe("Hello {constructor}");
  });

  it("shows the key when even English is missing, so gaps are visible in testing", () => {
    expect(t("en", "missing.key")).toBe("missing.key");
  });
});

describe("pickVoice", () => {
  const voices = [
    { lang: "en-US", name: "Google US English" },
    { lang: "hi-IN", name: "Google हिन्दी" },
    { lang: "bn-IN", name: "Bangla India" },
  ];

  it("picks the exact language voice", () => {
    expect(pickVoice(voices, "hi-IN")).toBe("Google हिन्दी");
  });

  it("picks a voice of the same language from another region", () => {
    expect(pickVoice([{ lang: "bn-BD", name: "Bangla" }], "bn-IN")).toBe("Bangla");
  });

  it("treats underscores and dashes in voice codes the same", () => {
    expect(pickVoice([{ lang: "en_US", name: "US" }, { lang: "en_IN", name: "India" }], "en-IN")).toBe("India");
  });

  it("uses a Hindi voice for Bhojpuri and Maithili when they have none", () => {
    expect(pickVoice(voices, "bho-IN")).toBe("Google हिन्दी");
    expect(pickVoice(voices, "mai-IN")).toBe("Google हिन्दी");
  });

  it("returns null when this device has no voice for the language", () => {
    expect(pickVoice(voices, "sat-IN")).toBeNull();
    expect(pickVoice([], "hi-IN")).toBeNull();
  });
});

describe("langForScript", () => {
  it("picks the voice language from the script of the text", async () => {
    const { langForScript } = await import("../lib/speak");
    expect(langForScript("मात्रा का अभ्यास करें")).toBe("hi");
    expect(langForScript("கவனம் தேவை")).toBe("ta");
    expect(langForScript("মনোযোগ দরকার")).toBe("bn");
    expect(langForScript("توجہ چاہیے")).toBe("ur");
    expect(langForScript("ਧਿਆਨ")).toBe("pa");
    expect(langForScript("Revise fractions")).toBe("en");
  });
});

describe("splitForSpeech", () => {
  it("splits long text into sentences so Chrome does not cut it off", async () => {
    const { splitForSpeech } = await import("../lib/speak");
    expect(splitForSpeech("पहला वाक्य। दूसरा वाक्य? Third one! Fourth.")).toEqual(["पहला वाक्य।", "दूसरा वाक्य?", "Third one!", "Fourth."]);
  });

  it("breaks a very long sentence at commas or spaces, never above 180 characters", async () => {
    const { splitForSpeech } = await import("../lib/speak");
    const long = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
    const parts = splitForSpeech(long);
    expect(parts.every((part) => part.length <= 180)).toBe(true);
    expect(parts.join(" ")).toBe(long);
  });

  it("keeps decimal numbers and short forms whole", async () => {
    const { splitForSpeech } = await import("../lib/speak");
    expect(splitForSpeech("Half of 7 is 3.5. Rs.20 is fine?Yes. Good.")).toEqual(["Half of 7 is 3.5.", "Rs.20 is fine?Yes.", "Good."]);
  });

  it("returns nothing for blank text", async () => {
    const { splitForSpeech } = await import("../lib/speak");
    expect(splitForSpeech("   ")).toEqual([]);
  });
});

describe("matchesLanguage", () => {
  const find = (query: string) => LANGUAGES.filter((language) => matchesLanguage(language, query)).map((language) => language.code);
  it("finds a language by the other names parents type", () => {
    expect(find("bangla")).toEqual(["bn"]);
    expect(find("Farsi")).toEqual(["prs"]);
    expect(find("oriya")).toEqual(["or"]);
  });
  it("ignores accents, so 'espanol' finds Español", () => {
    expect(find("espanol")).toEqual(["es"]);
    expect(find("kreyol")).toEqual(["ht"]);
  });
  it("still finds by English name, native name and code", () => {
    expect(find("tamil")).toEqual(["ta"]);
    expect(find("हिन्दी")).toEqual(["hi"]);
    expect(find("ur")).toContain("ur");
  });
});
