package app.pagetogether

import org.junit.Assert.assertEquals
import org.junit.Test

// The same cases as the web app's src/lib/checkArithmetic.test.ts, so both platforms mark a page the same way.
class ArithmeticTest {
    private fun verdict(question: String, answer: String): String = when (val check = checkArithmetic(question, answer)) {
        is ArithmeticCheck.Decided -> if (check.correct) "correct" else "wrong"
        ArithmeticCheck.Undecidable -> "undecidable"
    }

    @Test fun correctAddition() = assertEquals(ArithmeticCheck.Decided(true, 19.0), checkArithmetic("Q1) 12 + 7 = ?", "19"))

    @Test fun wrongSubtractionGivesRightAnswer() = assertEquals(ArithmeticCheck.Decided(false, 7.0), checkArithmetic("Q2) 15 - 8 = ?", "6"))

    @Test fun multiplicationAndDivisionSigns() {
        assertEquals("correct", verdict("3 x 4", "12"))
        assertEquals("correct", verdict("3 × 4", "12"))
        assertEquals("wrong", verdict("3 * 4", "13"))
        assertEquals("correct", verdict("20 ÷ 5", "4"))
        assertEquals("correct", verdict("21 / 7", "3"))
    }

    @Test fun fractionsOfANumber() {
        assertEquals(ArithmeticCheck.Decided(true, 4.0), checkArithmetic("Q3) 1/2 of 8 = ?", "4"))
        assertEquals("wrong", verdict("3/4 of 12", "8"))
        assertEquals("correct", verdict("8 ÷ 1/2 of 4", "4"))
    }

    @Test fun orderOfOperationsAndLabels() {
        assertEquals("correct", verdict("2 + 3 x 4", "14"))
        assertEquals("correct", verdict("12 - 3 + 4", "13"))
        assertEquals("correct", verdict("10 - 4 - 2", "4"))
        assertEquals("correct", verdict("5 - 2 x 3", "-1"))
        assertEquals("correct", verdict("8 / 2 / 2", "2"))
        assertEquals("correct", verdict("Q10. 3 + 4", "7"))
        assertEquals("correct", verdict("(a) 6 + 2", "8"))
        assertEquals("correct", verdict("b) 9 - 3", "6"))
        assertEquals("correct", verdict("2) 5 + 5", "10"))
        assertEquals("correct", verdict("प्र.1 4 + 4", "8"))
    }

    @Test fun answerForms() {
        assertEquals("correct", verdict("12 + 7", " 19 "))
        assertEquals("correct", verdict("12 + 7", "Ans: 19"))
        assertEquals("correct", verdict("12 + 7", "12 + 7 = 19"))
        assertEquals("correct", verdict("12 + 7", "19 ✓"))
        assertEquals("correct", verdict("12 + 7", "Q1) 19"))
        assertEquals("correct", verdict("999 + 1", "1,000"))
        assertEquals("correct", verdict("0.25 + 0.25", ".5"))
        assertEquals("correct", verdict("12 + 7", "Rs.19"))
        assertEquals("correct", verdict("12 + 7", "₹19"))
        assertEquals("correct", verdict("3 - 8", "Ans -5"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("3 x 4", "3×4"))
        assertEquals("correct", verdict("3 x 4", "12 ✗"))
        assertEquals("correct", verdict("6 + 6 = ____", "12"))
    }

    @Test fun fractionsDecimalsRemainders() {
        assertEquals("correct", verdict("2.5 + 1.25", "3.75"))
        assertEquals("correct", verdict("1/2 + 1/4", "3/4"))
        assertEquals("correct", verdict("1 ÷ 2", "1/2"))
        assertEquals("wrong", verdict("1 ÷ 2", "1/3"))
        assertEquals("correct", verdict("10 / 3", "3.33"))
        assertEquals("wrong", verdict("10 / 3", "3.5"))
        assertEquals("correct", verdict("17 ÷ 5", "3 R 2"))
        assertEquals("wrong", verdict("17 ÷ 5", "3 R 1"))
        assertEquals("correct", verdict("(17) / 5", "3 R 2"))
        assertEquals("wrong", verdict("2.5 + 1.25", "3.8"))
        assertEquals("wrong", verdict("0.25 + 0.1", "0.4"))
        assertEquals("wrong", verdict("1.45 + 0.1", "1.5"))
        assertEquals("correct", verdict("0.25 + 0.1", "0.35"))
    }

    @Test fun signsAndScripts() {
        assertEquals("correct", verdict("15 − 8", "7"))
        assertEquals("correct", verdict("3 - 8", "−5"))
        assertEquals("correct", verdict("3 – 8", "-5"))
        assertEquals("correct", verdict("-3 + 5", "2"))
        assertEquals("correct", verdict("१२ + ७", "१९"))
        assertEquals("wrong", verdict("१५ − ८", "६"))
        assertEquals("correct", verdict("১২ + ৭", "১৯"))
        assertEquals("correct", verdict("૧૨ + ૭", "૧૯"))
        assertEquals("correct", verdict("99999 + 1", "1,00,000"))
    }

    @Test fun aSumLeftBlankNeedsAttentionWithTheRightAnswer() {
        assertEquals(ArithmeticCheck.Decided(false, 12.0), checkArithmetic("3 x 4", ""))
        assertEquals(ArithmeticCheck.Decided(false, 9.0), checkArithmetic("3/4 of 12 =", "  "))
    }

    @Test fun undecidable() {
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("Write the opposite of hot", "cold"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("Solve: x + 3 = 5", "2"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("12 + 7", "1 9"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("12 + 7", "19 or 20"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("999999 x 999999", "999998000001"))
        assertEquals("correct", verdict("99999 x 9999", "999890001"))
        assertEquals("wrong", verdict("99999 x 9999", "999890002"))
        assertEquals(ArithmeticCheck.Undecidable, checkArithmetic("5 ÷ 0", "0"))
    }

    @Test fun rightAnswerWrittenLikeTheChild() {
        assertEquals("2/3", formatExpected("1/3 + 1/3", "2/6", 0.6667))
        assertEquals("1/2", formatExpected("1/4 + 1/4", "2/8", 0.5))
        assertEquals("1/3", formatExpected("5/6 - 1/2", "4/4", 0.3333))
        assertEquals("0.5", formatExpected("1/4 + 1/4", "0.4", 0.5))
        assertEquals("0.7", formatExpected("0.5 + 0.2", "0.6", 0.7))
        assertEquals("1", formatExpected("1/2 + 1/2", "2", 1.0))
        assertEquals("2.4", formatExpected("12 ÷ 5", "2", 2.4))
        assertEquals("५", formatExpected("९ - ४", "६", 5.0))
        assertEquals("২০", formatExpected("১২ + ৮", "২১", 20.0))
    }
}
