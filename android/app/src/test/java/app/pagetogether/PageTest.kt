package app.pagetogether

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PageTest {
    private val modelText = """Here it is: {"subject":"Maths","topic":"Fractions","teacherNote":"Revise fractions.","items":[
        {"question":"Q1) 12 + 7 =","childAnswer":"19"},
        {"question":"Q2) 15 - 8 = 6","childAnswer":""},
        {"question":"hot - cold","childAnswer":""},
        {"question":"","childAnswer":"5"}]}"""

    @Test fun readsTheModelsJsonAndChecksTheSums() {
        val page = parsePage(modelText)
        assertEquals("Maths", page.subject)
        assertEquals("Revise fractions.", page.teacherNote)
        assertEquals(3, page.items.size)
        assertEquals(Status.CORRECT, page.items[0].status)
        assertEquals(Item("Q2) 15 - 8", "6", Status.NEEDS_ATTENTION, "7"), page.items[1])
        assertEquals(Item("hot", "cold", Status.PLEASE_CHECK), page.items[2])
    }

    @Test fun aPageTheModelCouldNotReallyReadShowsNoQuestions() {
        val page = parsePage("""{"readable":false,"subject":"Maths","topic":"Addition","teacherNote":"","items":[{"question":"312 + 145","childAnswer":"457"}]}""")
        assertEquals(0, page.items.size)
    }

    @Test fun aCorrectionIsCheckedAgainAndMarked() {
        val fixed = parsePage(modelText).fix(1, "", "7")
        assertEquals(Status.CORRECT, fixed.items[1].status)
        assertTrue(fixed.items[1].corrected)
        assertEquals("Q2) 15 - 8", fixed.items[1].question)
    }

    @Test(expected = IllegalStateException::class)
    fun textWithoutJsonIsAClearError() {
        parsePage("I cannot read this photo.")
    }

    @Test fun explanationNeedsASummaryAndQuestions() {
        val explanation = parseExplanation("""{"summary":"Fractions","method":"Share equally","everydayExample":"Rotis","questions":[{"ask":"Half of 10?","answer":"5"},{"ask":"","answer":"x"}],"teacherNoteMeaning":"Practise"}""")
        assertEquals(listOf("Half of 10?" to "5"), explanation.questions)
    }

    @Test fun wordAnswersAreJudgedOnceAndCodeMarksStay() {
        val page = parsePage(modelText)
        assertEquals(listOf(2), page.needsCloud)
        val verdicts = parseVerdicts("""{"verdicts":[{"index":2,"correct":true},{"index":0,"correct":false,"expected":"20"},{"index":2,"correct":false}]}""", page)
        assertEquals(listOf(Verdict(2, true)), verdicts)
        val judged = page.withVerdicts(verdicts)
        assertEquals(Status.CORRECT, judged.items[2].status)
        assertEquals(Status.CORRECT, judged.items[0].status)
        assertEquals(emptyList<Int>(), judged.needsCloud)
    }

    @Test fun anExpectedAnswerThatSaysItDependsStaysForTheParent() {
        val page = parsePage(modelText)
        val verdicts = parseVerdicts("""{"verdicts":[{"index":2,"correct":false,"expected":"It depends on the page"}]}""", page)
        assertEquals(listOf(Verdict(2, false, unsure = true)), verdicts)
        val judged = page.withVerdicts(verdicts)
        assertEquals(Status.PLEASE_CHECK, judged.items[2].status)
        assertEquals(emptyList<Int>(), judged.needsCloud)
    }

    @Test fun aBareListOfVerdictsIsReadToo() {
        val page = parsePage(modelText)
        assertEquals(listOf(Verdict(2, false, "big")), parseVerdicts("""[{"index": 2, "correct": false, "expected": "big"}]""", page))
    }

    @Test fun aNoteTheModelWroteAsNullIsEmpty() {
        val page = parsePage("""{"subject": "English", "topic": "Essay", "teacherNote": "null", "items": [{"question": "12 + 7", "childAnswer": "N/A"}]}""")
        assertEquals("", page.teacherNote)
        assertEquals("", page.items[0].childAnswer)
    }

    @Test fun theTeachersRemarkIsTheNoteNeverAlsoAQuestion() {
        val remark = "Punten kloppen niet, kijk nog eens goed"
        val page = parsePage("""{"subject": "Maths", "topic": "Graphs", "teacherNote": "$remark", "items": [{"question": "$remark", "childAnswer": ""}, {"question": "3 + 4", "childAnswer": "7"}]}""")
        assertEquals(remark, page.teacherNote)
        assertEquals(listOf("3 + 4"), page.items.map { it.question })
    }
}
