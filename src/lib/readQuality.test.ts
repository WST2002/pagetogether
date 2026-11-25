import { describe, expect, it } from "vitest";
import { parsePageResult } from "./pageResult";
import { looksUnreliable } from "./readQuality";

const page = (items: [string, string][]) =>
  parsePageResult(JSON.stringify({ subject: "", topic: "", teacherNote: "", items: items.map(([question, childAnswer]) => ({ question, childAnswer })) }));

// Real on-device reads of handwritten notebook pages (25 Nov eval), where the on-device model went wrong.
describe("looksUnreliable: on-device reads that went wrong", () => {
  it("flags a page broken into scraps of working (division sums split into 10 items)", () => {
    expect(
      looksUnreliable(
        page([
          ["Divide and find the quotient @ 804 m 84 cm by 4", "201 cm"],
          ["804 m 84 cm by 4", "201 cm"],
          ["804 m", "804 x 100"],
          ["804 m", "80400 cm"],
          ["80484(2012)", "80400 cm + 84 cm"],
          ["80484 -8 ---", ""],
          ["80400 -8 ---", ""],
          ["---4 ---4 ---4 ---4 ---4 ---4", ""],
          ["20121 cm -20121 cm", ""],
          ["201 cm", ""],
        ]),
      ),
    ).toBe(true);
  });

  it("flags scraps even when one invented line happens to add up", () => {
    expect(
      looksUnreliable(
        page([
          ["7Km 500 m by 6", "7Km 500m 6y8"],
          ["1Km", "1000 m"],
          ["7Km", "7000 m"],
          ["7000m + 500m", "7500 m"],
          ["7500 - 6250", "1250 m"],
          ["x 30", "1000m + 250 m"],
          ["1Km 7.25m", "1Km 7.25m"],
        ]),
      ),
    ).toBe(true);
  });

  it("flags a blank page read as letters and numbers", () => {
    expect(looksUnreliable(page([["B=original", "10"], ["A=daughter", "5"], ["B-daughter", "5"]]))).toBe(true);
  });

  it("flags Indian-script pages, which the on-device model invented text for", () => {
    expect(
      looksUnreliable(
        page([
          ["1. एक बहुभुज के छोटे कोणों की संख्या अज्ञात क्रियाओं द्वारा प्राप्त करें।", ""],
          ["30 कोणों वाले बहुभुज में कुल किन कोणों का योग होता है?", "30"],
        ]),
      ),
    ).toBe(true);
  });

  it("flags a line where one word repeats again and again", () => {
    expect(looksUnreliable(page([["In maths multiply multiply multiply multiply", ""], ["Name a fruit", "mango"]]))).toBe(true);
  });
});

describe("looksUnreliable: reads to keep", () => {
  it("keeps a page of sums, even with no words", () => {
    expect(looksUnreliable(page([["12 + 7", "19"], ["15 - 8", "6"], ["3 x 4", "12"], ["1/2 of 8", "4"]]))).toBe(false);
  });

  it("keeps one-word questions such as opposites or spellings", () => {
    expect(looksUnreliable(page([["hot", "cold"], ["big", "small"], ["up", "down"]]))).toBe(false);
  });

  it("keeps a word problem with one short line of working", () => {
    expect(
      looksUnreliable(
        page([
          ["length of 18 such ropes", "5540"],
          ["Kartika runs 1 Km 250m everyday. How much total distance will he run in April?", "37Km 500m"],
          ["1 Km 250 m x 30", "37 Km 500 m"],
        ]),
      ),
    ).toBe(false);
  });

  it("keeps a printed form filled in line after line", () => {
    const line = "The School will be remain closed on account of";
    expect(looksUnreliable(page([[line, "Rathyatra"], [line, "P.T.M"], [line, "Rainy day"], [line, "Raksha Bandhan"]]))).toBe(false);
  });
});
