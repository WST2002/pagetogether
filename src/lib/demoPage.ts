import { parsePageResult, type PageResult } from "./pageResult";

// The Maths sample page as already read, so "Show the guide again" can show the guide at once:
// no photo, no reading and nothing sent, even before the parent has checked a page.
export function demoPage(): PageResult {
  return parsePageResult(
    JSON.stringify({
      subject: "Maths",
      topic: "Fractions",
      teacherNote: "Revise fractions. Parents please check Q4.",
      homeworkDue: "",
      items: [
        { question: "Q1) 12 + 7 =", childAnswer: "19" },
        { question: "Q2) 15 - 8 =", childAnswer: "6" },
        { question: "Q3) 1/2 of 8 =", childAnswer: "4" },
        { question: "Q4) 3/4 of 12 =", childAnswer: "8" },
        { question: "Q5) 3 x 4 =", childAnswer: "12" },
      ],
    }),
  );
}
