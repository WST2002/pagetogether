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
}
