package app.pagetogether

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.CompositionLocalProvider
import androidx.core.content.FileProvider
import kotlinx.coroutines.launch
import java.io.File
import java.util.Locale

private val Paper = Color(0xFFFBF8F1)
private val Ink = Color(0xFF1E2A5A)
private val Accent = Color(0xFFE8742F)
private val Good = Color(0xFF1E7D4F)
private val Warn = Color(0xFFB4530A)
private val Muted = Color(0xFF5B6280)

private sealed interface Screen {
    data object Home : Screen
    data class Reading(val photo: Bitmap, val error: String? = null, val canTryCloud: Boolean = false) : Screen
    data object Result : Screen
    data object Explain : Screen
    data object Ask : Screen
}

class MainActivity : ComponentActivity() {
    private var tts: TextToSpeech? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The app is always light, so the status and navigation bar icons stay dark even when the phone uses dark mode.
        val light = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = light, navigationBarStyle = light)
        tts = TextToSpeech(this) {}
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Ink, secondary = Accent, background = Paper, surface = Color.White)) {
                App(speak = ::speak, stopSpeaking = { tts?.stop() })
            }
        }
    }

    private fun speak(text: String, language: Language) {
        tts?.language = Locale.forLanguageTag(language.tts)
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "pagetogether")
    }

    override fun onDestroy() {
        tts?.shutdown()
        super.onDestroy()
    }
}

@Composable
private fun App(speak: (String, Language) -> Unit, stopSpeaking: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var screen by remember { mutableStateOf<Screen>(Screen.Home) }
    var page by remember { mutableStateOf<Page?>(null) }
    var source by remember { mutableStateOf(Source.CLOUD) }
    var photoSent by remember { mutableStateOf(false) }
    var askConsent by remember { mutableStateOf<Bitmap?>(null) }
    var language by remember { mutableStateOf(LANGUAGES[1]) }
    val explanations = remember { mutableStateOf(mapOf<String, Explanation>()) }
    var run by remember { mutableStateOf(0) }
    var checking by remember { mutableStateOf(false) }
    var checkError by remember { mutableStateOf<String?>(null) }

    fun checkOthers() {
        val sent = page ?: return
        if (checking) return
        checking = true
        checkError = null
        scope.launch {
            try {
                val verdicts = Ai.judge(sent)
                // A line the parent corrected while the cloud was checking keeps the parent's version.
                val current = page ?: return@launch
                val still = verdicts.filter { v -> current.items.getOrNull(v.index)?.let { it.question == sent.items[v.index].question && it.childAnswer == sent.items[v.index].childAnswer } == true }
                page = current.withVerdicts(still)
                explanations.value = emptyMap()
            } catch (error: Throwable) {
                checkError = error.message ?: "Something went wrong. Please try again."
            } finally {
                checking = false
            }
        }
    }

    fun read(photo: Bitmap, cloud: Boolean) {
        val mine = ++run
        screen = Screen.Reading(photo)
        scope.launch {
            try {
                val (result, from) = if (cloud) Ai.readInCloud(photo) else Ai.readOnDevice(photo)
                if (mine != run) return@launch
                if (result.items.isEmpty()) {
                    screen = Screen.Reading(photo, "No questions found on this page. Try a closer, brighter photo of one page.", canTryCloud = !cloud)
                    return@launch
                }
                page = result
                source = from
                photoSent = cloud
                explanations.value = emptyMap()
                screen = Screen.Result
            } catch (error: Throwable) {
                if (mine == run) screen = Screen.Reading(photo, error.message ?: "Something went wrong. Please try again.", canTryCloud = !cloud)
            }
        }
    }

    fun start(photo: Bitmap) {
        scope.launch {
            if (Ai.deviceCanRead()) read(photo, cloud = false) else askConsent = photo
        }
    }

    val photoFile = remember { File(context.cacheDir, "page.jpg") }
    val photoUri: Uri = remember { FileProvider.getUriForFile(context, "${context.packageName}.files", photoFile) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
        if (taken) BitmapFactory.decodeFile(photoFile.path)?.let(::start)
    }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        uri?.let { start(ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, it)) { decoder, _, _ -> decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE }) }
    }

    fun back() {
        stopSpeaking()
        run++
        screen = when (screen) {
            Screen.Explain, Screen.Ask -> Screen.Result
            else -> Screen.Home
        }
    }
    BackHandler(enabled = screen != Screen.Home) { back() }

    Box(Modifier.fillMaxSize().background(Paper).safeDrawingPadding()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            when (val current = screen) {
                Screen.Home -> HomeScreen(
                    onCamera = { camera.launch(photoUri) },
                    onGallery = { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    onSample = { name -> context.assets.open("$name.jpg").use { BitmapFactory.decodeStream(it) }?.let(::start) },
                )
                is Screen.Reading -> ReadingScreen(current, onCancel = ::back, onTryCloud = { askConsent = current.photo })
                Screen.Result -> page?.let { p ->
                    ResultScreen(
                        page = p,
                        source = source,
                        photoSent = photoSent,
                        onBack = ::back,
                        onFix = { index, q, a -> page = p.fix(index, q, a); explanations.value = emptyMap() },
                        checking = checking,
                        checkError = checkError,
                        onCheck = ::checkOthers,
                        onExplain = { screen = Screen.Explain },
                        onAsk = { screen = Screen.Ask },
                        speak = { speak(it, LANGUAGES[0]) },
                    )
                }
                Screen.Explain -> page?.let { p ->
                    ExplainScreen(p, language, explanations.value[language.code], onBack = ::back, onLanguage = { stopSpeaking(); language = it }, speak = speak) { lang ->
                        Ai.explain(p, lang).also { explanations.value = explanations.value + (lang.code to it) }
                    }
                }
                Screen.Ask -> page?.let { p ->
                    AskScreen(p, language, explanations.value[language.code], onBack = ::back, speak = speak) { lang ->
                        Ai.explain(p, lang).also { explanations.value = explanations.value + (lang.code to it) }
                    }
                }
            }
        }
    }

    askConsent?.let { photo ->
        AlertDialog(
            onDismissRequest = { askConsent = null },
            title = { Text("Read this page in the cloud?", fontWeight = FontWeight.Bold) },
            text = {
                Text("To read it in the cloud, the photo is sent to Google's Gemini only to read this page. PageTogether does not keep it. Nothing is sent if you say no.", fontSize = 17.sp)
            },
            confirmButton = { Button(onClick = { askConsent = null; read(photo, cloud = true) }) { Text("Yes, read it in the cloud") } },
            dismissButton = { TextButton(onClick = { askConsent = null }) { Text("No, don't send it") } },
        )
    }
}

@Composable
private fun Heading(text: String, onBack: (() -> Unit)? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        onBack?.let {
            Box(Modifier.size(48.dp).clip(CircleShape).background(Color.White).border(1.dp, Color(0x221E2A5A), CircleShape).clickable(onClick = it), contentAlignment = Alignment.Center) {
                Text("←", fontSize = 22.sp, color = Ink)
            }
        }
        Text(text, fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, color = Ink, modifier = Modifier.semantics { heading() })
    }
}

@Composable
private fun CardBox(content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).border(1.dp, Color(0x141E2A5A), RoundedCornerShape(20.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        content()
    }
}

@Composable
private fun BigButton(text: String, primary: Boolean = true, onClick: () -> Unit) {
    if (primary) {
        Button(onClick = onClick, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp), shape = RoundedCornerShape(18.dp), colors = ButtonDefaults.buttonColors(containerColor = Ink)) {
            Text(text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
        }
    } else {
        OutlinedButton(onClick = onClick, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp), shape = RoundedCornerShape(18.dp)) {
            Text(text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = Ink)
        }
    }
}

@Composable
private fun HomeScreen(onCamera: () -> Unit, onGallery: () -> Unit, onSample: (String) -> Unit) {
    Heading("Tonight's page")
    Text("Take a photo of your child's notebook page. See what is right, what needs help, and why, in your language.", fontSize = 18.sp, color = Muted)
    BigButton("Take a photo of today's page", onClick = onCamera)
    BigButton("Choose a photo", primary = false, onClick = onGallery)
    Text("The photo is never sent without asking you. Only text is sent when you ask for an explanation.", fontSize = 15.sp, color = Muted)
    Spacer(Modifier.height(4.dp))
    Text("Try a sample page", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Ink, modifier = Modifier.semantics { heading() })
    BigButton("Maths: fractions", primary = false) { onSample("maths-fractions") }
    BigButton("English: opposites", primary = false) { onSample("english-words") }
}

@Composable
private fun ReadingScreen(state: Screen.Reading, onCancel: () -> Unit, onTryCloud: () -> Unit) {
    Heading(if (state.error == null) "Reading the page…" else "Could not read the page", onBack = onCancel)
    Image(state.photo.asImageBitmap(), contentDescription = "The notebook page", contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().heightIn(max = 360.dp).clip(RoundedCornerShape(20.dp)))
    if (state.error == null) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(28.dp), color = Accent)
            Text("Reading the page and checking the number answers…", fontSize = 17.sp, color = Ink)
        }
        TextButton(onClick = onCancel) { Text("Cancel", fontSize = 17.sp) }
    } else {
        Text(state.error, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFFB3261E), modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0x14B3261E)).padding(14.dp))
        if (state.canTryCloud) BigButton("Read it in the cloud instead", onClick = onTryCloud)
        BigButton("Home", primary = false, onClick = onCancel)
    }
}

@Composable
private fun SourceBadge(source: Source, photoSent: Boolean) {
    Text(
        if (source == Source.ON_DEVICE) "Page read on this device" else "Page read in the cloud",
        fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Ink,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(Color(0x1F2E86C1)).padding(horizontal = 12.dp, vertical = 6.dp),
    )
    Text(if (photoSent) "Photo: sent to the cloud only to read this page; PageTogether does not keep it" else "Photo: stayed on this device", fontSize = 14.sp, color = Muted)
}

@Composable
private fun ResultScreen(page: Page, source: Source, photoSent: Boolean, onBack: () -> Unit, onFix: (Int, String, String) -> Unit, checking: Boolean, checkError: String?, onCheck: () -> Unit, onExplain: () -> Unit, onAsk: () -> Unit, speak: (String) -> Unit) {
    var fixing by remember { mutableStateOf<Int?>(null) }
    Heading(listOf(page.subject, page.topic).filter { it.isNotBlank() }.joinToString(": ").ifBlank { "Today's page" }, onBack = onBack)
    SourceBadge(source, photoSent)
    val right = page.items.count { it.status == Status.CORRECT }
    val wrong = page.items.count { it.status == Status.NEEDS_ATTENTION }
    val open = page.items.count { it.status == Status.PLEASE_CHECK }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Count(right, "Correct", Good, Modifier.weight(1f))
        Count(wrong, "Needs attention", Warn, Modifier.weight(1f))
        Count(open, "Not checked yet", Muted, Modifier.weight(1f))
    }
    page.items.forEachIndexed { index, item ->
        CardBox {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val (mark, color) = when (item.status) {
                    Status.CORRECT -> "✓" to Good
                    Status.NEEDS_ATTENTION -> "!" to Warn
                    Status.PLEASE_CHECK -> "?" to Muted
                }
                Box(Modifier.size(36.dp).clip(CircleShape).background(color), contentAlignment = Alignment.Center) { Text(mark, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp) }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(item.question.replace(Regex("""\s*[=\-–—]\s*[_?.\s]*$"""), ""), fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = Ink)
                    Text("Your child wrote: ${item.childAnswer.ifBlank { "(blank)" }}", fontSize = 16.sp, color = Muted)
                    Text(
                        when (item.status) { Status.CORRECT -> "CORRECT"; Status.NEEDS_ATTENTION -> "NEEDS ATTENTION"; Status.PLEASE_CHECK -> "NOT CHECKED YET" },
                        fontSize = 13.sp, fontWeight = FontWeight.Bold, color = color,
                    )
                    item.expected?.let { Text("Right answer: $it", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Warn) }
                    if (item.corrected) Text("You corrected this", fontSize = 14.sp, color = Muted)
                }
            }
            TextButton(onClick = { fixing = index }) { Text("Fix what we read", fontSize = 16.sp) }
        }
    }
    if (page.needsCloud.isNotEmpty()) {
        // Above the button, so the parent sees why nothing changed even when the button sits at the bottom edge.
        checkError?.let { Text(it, fontSize = 16.sp, color = Color(0xFFB3261E)) }
        if (checking) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                CircularProgressIndicator(Modifier.size(24.dp), color = Accent)
                Text("Checking the other answers in the cloud…", fontSize = 17.sp, color = Ink)
            }
        } else {
            BigButton("Check the other answers", onClick = onCheck)
            Text("Only the words are sent, never the photo.", fontSize = 15.sp, color = Muted)
        }
    }
    if (page.teacherNote.isNotBlank()) {
        CardBox {
            Text("Teacher's note", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Ink)
            Text(page.teacherNote, fontSize = 17.sp, color = Color(0xFFB3261E))
            TextButton(onClick = { speak(page.teacherNote) }) { Text("Listen") }
        }
    }
    BigButton("Explain this to me", onClick = onExplain)
    BigButton("Ask my child", primary = false, onClick = onAsk)

    fixing?.let { index ->
        val item = page.items[index]
        var question by remember(index) { mutableStateOf(item.question) }
        var answer by remember(index) { mutableStateOf(item.childAnswer) }
        AlertDialog(
            onDismissRequest = { fixing = null },
            title = { Text("Fix what we read") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(question, { question = it }, label = { Text("Question") })
                    OutlinedTextField(answer, { answer = it }, label = { Text("Child's answer") })
                }
            },
            confirmButton = { Button(onClick = { onFix(index, question, answer); fixing = null }) { Text("Save") } },
            dismissButton = { TextButton(onClick = { fixing = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun Count(value: Int, label: String, color: Color, modifier: Modifier) {
    Column(modifier.clip(RoundedCornerShape(16.dp)).background(color.copy(alpha = 0.12f)).padding(vertical = 12.dp, horizontal = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("$value", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = color)
        Text(label, fontSize = 13.sp, color = color, textAlign = TextAlign.Center)
    }
}

@Composable
private fun LanguageChips(selected: Language, onLanguage: (Language) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        LANGUAGES.forEach { lang ->
            val on = lang == selected
            Text(
                lang.native, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = if (on) Color.White else Ink,
                modifier = Modifier.clip(RoundedCornerShape(50)).background(if (on) Ink else Color.White).border(1.dp, Color(0x331E2A5A), RoundedCornerShape(50)).clickable { onLanguage(lang) }.padding(horizontal = 16.dp, vertical = 10.dp),
            )
        }
    }
}

@Composable
private fun rememberExplanation(language: Language, existing: Explanation?, load: suspend (Language) -> Explanation): Triple<Explanation?, String?, () -> Unit> {
    var error by remember(language) { mutableStateOf<String?>(null) }
    var attempt by remember(language) { mutableStateOf(0) }
    LaunchedEffect(language, existing, attempt) {
        if (existing == null) {
            error = null
            runCatching { load(language) }.onFailure { error = it.message ?: "Something went wrong. Please try again." }
        }
    }
    return Triple(existing, error) { attempt++ }
}

@Composable
private fun ErrorWithRetry(error: String, onRetry: () -> Unit) {
    Text(error, fontSize = 17.sp, color = Color(0xFFB3261E))
    BigButton("Try again", primary = false, onClick = onRetry)
}

@Composable
private fun ExplainScreen(page: Page, language: Language, existing: Explanation?, onBack: () -> Unit, onLanguage: (Language) -> Unit, speak: (String, Language) -> Unit, load: suspend (Language) -> Explanation) {
    Heading("Today's lesson", onBack = onBack)
    LanguageChips(language, onLanguage)
    val (explanation, error, retry) = rememberExplanation(language, existing, load)
    CompositionLocalProvider(LocalLayoutDirection provides if (language.rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
        when {
            explanation != null -> {
                Text("Explained in the cloud (text only)", fontSize = 14.sp, color = Muted)
                listOf(
                    "What your child practised" to explanation.summary,
                    "How the school teaches it" to explanation.method,
                    "An example from home" to explanation.everydayExample,
                    "The teacher's note" to explanation.teacherNoteMeaning,
                ).forEach { (title, text) ->
                    CardBox {
                        Text(title, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = Ink)
                        Text(text, fontSize = 18.sp, color = Ink, lineHeight = 26.sp)
                        TextButton(onClick = { speak(text, language) }) { Text("Listen") }
                    }
                }
            }
            error != null -> ErrorWithRetry(error, retry)
            else -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                CircularProgressIndicator(Modifier.size(24.dp), color = Accent)
                Text("Writing it in ${language.native}…", fontSize = 17.sp, color = Ink)
            }
        }
    }
}

@Composable
private fun AskScreen(page: Page, language: Language, existing: Explanation?, onBack: () -> Unit, speak: (String, Language) -> Unit, load: suspend (Language) -> Explanation) {
    Heading("Ask my child", onBack = onBack)
    val (explanation, error, retry) = rememberExplanation(language, existing, load)
    var index by remember { mutableStateOf(0) }
    var shown by remember { mutableStateOf(false) }
    var right by remember { mutableStateOf(0) }
    when {
        explanation != null && index < explanation.questions.size -> {
            val (ask, answer) = explanation.questions[index]
            Text("Question ${index + 1} of ${explanation.questions.size}", fontSize = 15.sp, color = Muted)
            CardBox {
                Text(ask, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Ink, lineHeight = 30.sp)
                TextButton(onClick = { speak(ask, language) }) { Text("Listen") }
            }
            if (!shown) BigButton("Show answer") { shown = true } else {
                CardBox { Text("Answer: $answer", fontSize = 19.sp, color = Good, fontWeight = FontWeight.SemiBold) }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(Modifier.weight(1f)) { BigButton("Got it right") { right++; index++; shown = false } }
                    Box(Modifier.weight(1f)) { BigButton("Not yet", primary = false) { index++; shown = false } }
                }
            }
        }
        explanation != null -> {
            CardBox {
                Text("You marked $right of ${explanation.questions.size} answers right.", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Ink)
                Text("Ask again tomorrow, it helps the lesson stay.", fontSize = 17.sp, color = Muted)
            }
            BigButton("Back to the page", primary = false, onClick = onBack)
        }
        error != null -> ErrorWithRetry(error, retry)
        else -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(24.dp), color = Accent)
            Text("Making three questions…", fontSize = 17.sp, color = Ink)
        }
    }
}
