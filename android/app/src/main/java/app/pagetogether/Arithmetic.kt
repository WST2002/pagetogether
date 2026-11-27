package app.pagetogether

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.round

// The same exact arithmetic checker as the web app (src/lib/checkArithmetic.ts): code decides sums, never the model.
sealed interface ArithmeticCheck {
    data class Decided(val correct: Boolean, val expected: Double) : ArithmeticCheck
    data object Undecidable : ArithmeticCheck
}

private const val EPSILON = 1e-9
private const val MAX_CHECKABLE = 1e9
private fun close(a: Double, b: Double) = abs(a - b) <= max(EPSILON, 1e-12 * max(abs(a), abs(b)))
private fun isWhole(value: Double) = close(value, round(value))

private val DIGIT_ZEROS = intArrayOf(0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x1c50)

private fun zeroOf(code: Int): Int? = DIGIT_ZEROS.firstOrNull { code >= it && code <= it + 9 }

private fun toAsciiDigits(value: String): String = buildString {
    var i = 0
    while (i < value.length) {
        val code = value.codePointAt(i)
        val zero = if (Character.isDigit(code) && code > 0x7f) zeroOf(code) else null
        if (zero != null) append(code - zero) else appendCodePoint(code)
        i += Character.charCount(code)
    }
}

private val INDIAN_OR_WESTERN_COMMAS = Regex("""\d{1,3}(?:,\d{2})+,\d{3}(?![\d,])|\d{1,3}(?:,\d{3})+(?![\d,])""")

fun normaliseText(value: String): String =
    toAsciiDigits(value)
        .replace(Regex("[−–—]"), "-")
        .replace("·", "*")
        .replace("⁄", "/")
        .replace(INDIAN_OR_WESTERN_COMMAS) { it.value.replace(",", "") }

private val LABELS = listOf(
    Regex("""^\s*q\s*\d+\s*[).:]?\s*""", RegexOption.IGNORE_CASE),
    Regex("""^\s*प्र\s*\.?\s*\d+\s*[).:]?\s*"""),
    Regex("""^\s*\(?[a-z]\)\s*""", RegexOption.IGNORE_CASE),
    Regex("""^\s*\d+\s*[).:](?=\s)\s*"""),
)

private fun stripLabel(value: String): String {
    for (label in LABELS) if (label.containsMatchIn(value)) return label.replaceFirst(value, "")
    return value
}

fun cleanQuestion(question: String): String = stripLabel(normaliseText(question).trim())

private fun normaliseQuestion(question: String): String? {
    var q = cleanQuestion(question)
    q = q.replace(Regex("""=\s*[_?.\s]*$"""), "")
    if (q.contains('=')) q = q.substring(0, q.indexOf('='))
    q = q.replace(Regex("""(\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)\s+of\s+(\d+(?:\.\d+)?)""", RegexOption.IGNORE_CASE), "((\$1/\$2)*\$3)")
    q = q.replace(Regex("[×xX]"), "*").replace("÷", "/").replace(Regex("""\s+"""), "")
    if (q.isEmpty() || !Regex("""^[\d.+\-*/()]+$""").matches(q) || !Regex("""\d[+\-*/(]|\)[+\-*/]""").containsMatchIn(q)) return null
    return q
}

private sealed interface Token {
    data class Num(val value: Double) : Token
    data class Op(val symbol: Char) : Token
}

private fun tokenise(expr: String): List<Token>? {
    val tokens = mutableListOf<Token>()
    var consumed = 0
    var negateNext = false
    for (match in Regex("""\d+(?:\.\d+)?|\.\d+|[+\-*/()]""").findAll(expr)) {
        consumed += match.value.length
        val part = match.value
        val previous = tokens.lastOrNull()
        val expectsValue = previous == null || (previous is Token.Op && previous.symbol != ')')
        if (part == "-" && expectsValue) {
            negateNext = !negateNext
            continue
        }
        if (part[0].isDigit() || part[0] == '.') {
            val number = part.toDouble()
            tokens += Token.Num(if (negateNext) -number else number)
            negateNext = false
        } else {
            if (negateNext) return null
            tokens += Token.Op(part[0])
        }
    }
    return if (consumed == expr.length && !negateNext) tokens else null
}

private fun precedence(op: Char) = if (op == '+' || op == '-') 1 else 2

private fun evaluate(tokens: List<Token>): Double? {
    val output = ArrayDeque<Double>()
    val ops = ArrayDeque<Char>()
    fun apply(): Boolean {
        val op = ops.removeLastOrNull() ?: return false
        val b = output.removeLastOrNull() ?: return false
        val a = output.removeLastOrNull() ?: return false
        if (op == '/' && b == 0.0) return false
        output.addLast(
            when (op) {
                '+' -> a + b
                '-' -> a - b
                '*' -> a * b
                '/' -> a / b
                else -> return false
            },
        )
        return true
    }
    for (token in tokens) {
        when {
            token is Token.Num -> output.addLast(token.value)
            (token as Token.Op).symbol == '(' -> ops.addLast('(')
            token.symbol == ')' -> {
                while (ops.isNotEmpty() && ops.last() != '(') if (!apply()) return null
                if (ops.removeLastOrNull() != '(') return null
            }
            else -> {
                while (ops.isNotEmpty() && ops.last() != '(' && precedence(ops.last()) >= precedence(token.symbol)) if (!apply()) return null
                ops.addLast(token.symbol)
            }
        }
    }
    while (ops.isNotEmpty()) if (ops.last() == '(' || !apply()) return null
    return output.singleOrNull()?.takeIf { it.isFinite() }
}

private sealed interface ChildAnswer {
    data class Value(val value: Double, val decimals: Int) : ChildAnswer
    data class Fraction(val value: Double) : ChildAnswer
    data class Remainder(val quotient: Int, val remainder: Int) : ChildAnswer
}

private val CURRENCY = Regex("""^\s*(?:rs\.?|inr|₹)\s*""", RegexOption.IGNORE_CASE)

private fun readChildAnswer(answer: String): ChildAnswer? {
    var a = normaliseText(answer).trim()
    if (a.contains('=')) a = a.substring(a.lastIndexOf('=') + 1)
    a = CURRENCY.replace(a, "")
    a = stripLabel(a).replace(Regex("""^\s*[a-z]+\s*(?::|-(?=\s))\s*""", RegexOption.IGNORE_CASE), "")
    a = CURRENCY.replace(a, "")
    a = a.replace(Regex("[✓✔☑]"), "").replace(Regex("""(^|[^\d\s])\s*[✗✘×]|[✗✘×]\s*(?=$|[^\d\s])"""), "$1").trim()

    Regex("""^(-?\d+)\s*(?:r|rem|remainder)\.?\s*(\d+)$""", RegexOption.IGNORE_CASE).find(a)?.let {
        return ChildAnswer.Remainder(it.groupValues[1].toInt(), it.groupValues[2].toInt())
    }
    Regex("""^(-?\d+)\s*/\s*(\d+)$""").find(a)?.let {
        val bottom = it.groupValues[2].toDouble()
        return if (bottom == 0.0) null else ChildAnswer.Fraction(it.groupValues[1].toDouble() / bottom)
    }
    val numbers = Regex("""-?(?:\d+(?:\.\d+)?|\.\d+)""").findAll(a).map { it.value }.toList()
    if (numbers.size != 1) return null
    val decimals = if (numbers[0].contains('.')) numbers[0].substringAfter('.').length else 0
    return ChildAnswer.Value(numbers[0].toDouble(), decimals)
}

fun checkArithmetic(question: String, childAnswer: String): ArithmeticCheck {
    val expr = normaliseQuestion(question) ?: return ArithmeticCheck.Undecidable
    val tokens = tokenise(expr) ?: return ArithmeticCheck.Undecidable
    val expected = evaluate(tokens)
    // A sum the child left blank is not done: it needs attention, and the parent sees the right answer.
    if (childAnswer.isBlank() && expected != null && abs(expected) <= MAX_CHECKABLE) return ArithmeticCheck.Decided(false, round(expected * 1e4) / 1e4)
    val given = readChildAnswer(childAnswer)
    if (expected == null || given == null || abs(expected) > MAX_CHECKABLE) return ArithmeticCheck.Undecidable
    val shown = round(expected * 1e4) / 1e4

    when (given) {
        is ChildAnswer.Remainder -> {
            val division = Regex("""^(\d+)/(\d+)$""").find(expr.replace(Regex("[()]"), "")) ?: return ArithmeticCheck.Undecidable
            val dividend = division.groupValues[1].toInt()
            val divisor = division.groupValues[2].toInt()
            val correct = given.quotient == floor(dividend.toDouble() / divisor).toInt() && given.remainder == dividend % divisor
            return ArithmeticCheck.Decided(correct, shown)
        }
        is ChildAnswer.Fraction -> return ArithmeticCheck.Decided(close(given.value, expected), shown)
        is ChildAnswer.Value -> {
            if (isWhole(expected)) return ArithmeticCheck.Decided(close(given.value, expected), shown)
            val terminates = close(round(expected * 1e6) / 1e6, expected)
            if (terminates) return ArithmeticCheck.Decided(close(given.value, expected), shown)
            if (given.decimals == 0) return ArithmeticCheck.Undecidable
            val tolerance = 0.5 * Math.pow(10.0, -given.decimals.toDouble()) + EPSILON
            return ArithmeticCheck.Decided(abs(given.value - expected) <= tolerance, shown)
        }
    }
}

private fun asFraction(value: Double): String? {
    for (bottom in 2..100) {
        val top = round(value * bottom).toLong()
        if (abs(value - top.toDouble() / bottom) <= 5e-5) return "$top/$bottom"
    }
    return null
}

private fun plain(value: Double): String = if (isWhole(value)) round(value).toLong().toString() else value.toBigDecimal().stripTrailingZeros().toPlainString()

private fun inChildDigits(text: String, childAnswer: String, question: String): String {
    val sample = (childAnswer + question).codePoints().toArray().firstOrNull { Character.isDigit(it) && it > 0x7f && zeroOf(it) != null }
    val zero = sample?.let { zeroOf(it) } ?: return text
    return buildString { text.forEach { c -> if (c in '0'..'9') appendCodePoint(zero + (c - '0')) else append(c) } }
}

// The right answer as a teacher would write it: a fraction for fraction sums, in the child's own digits.
fun formatExpected(question: String, childAnswer: String, expected: Double): String {
    val fractions = Regex("""\d\s*/\s*\d""").containsMatchIn(normaliseText(question)) && !normaliseText(childAnswer).contains('.')
    val shown = if (!isWhole(expected) && fractions) asFraction(expected) ?: plain(expected) else plain(expected)
    return inChildDigits(shown, childAnswer, question)
}
