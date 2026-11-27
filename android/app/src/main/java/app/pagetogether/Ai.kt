package app.pagetogether

import android.graphics.Bitmap
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.withTimeout

enum class Source { ON_DEVICE, CLOUD }

// Hybrid inference with Firebase AI Logic, the same choices as the web app:
// the photo is read on the device (ONLY_ON_DEVICE) when Gemini Nano is ready, and in the cloud (ONLY_IN_CLOUD)
// only after the parent says yes. PREFER_ON_DEVICE is not used for the photo: its silent fallback would upload it.
@OptIn(PublicPreviewAPI::class)
object Ai {
    // Tried in order; a busy or used-up model falls through to the next, as on the web.
    private val CLOUD_MODELS = listOf("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-flash-lite-latest")
    private val ai get() = Firebase.ai(backend = GenerativeBackend.googleAI())

    suspend fun deviceCanRead(): Boolean =
        runCatching { FirebaseAIOnDevice.checkStatus() == OnDeviceModelStatus.AVAILABLE }.getOrDefault(false)

    private fun Bitmap.forModel(): Bitmap {
        val longest = maxOf(width, height)
        if (longest <= 1536) return this
        val scale = 1536f / longest
        return Bitmap.createScaledBitmap(this, (width * scale).toInt(), (height * scale).toInt(), true)
    }

    suspend fun readOnDevice(photo: Bitmap): Pair<Page, Source> {
        val model = ai.generativeModel(
            modelName = CLOUD_MODELS.first(),
            onDeviceConfig = OnDeviceConfig(mode = InferenceMode.ONLY_ON_DEVICE),
        )
        val response = withTimeout(120_000) { model.generateContent(content { image(photo.forModel()); text(READ_PROMPT) }) }
        return parsePage(response.text.orEmpty()) to response.inferenceSource.toSource()
    }

    suspend fun readInCloud(photo: Bitmap): Pair<Page, Source> {
        val scaled = photo.forModel()
        val (text, source) = cloud(content { image(scaled); text(READ_PROMPT) })
        return parsePage(text) to source
    }

    suspend fun explain(page: Page, language: Language): Explanation =
        parseExplanation(cloud(content { text(explainPrompt(page, language)) }).first)

    // Only the question and answer text of undecided items is sent, never the photo.
    suspend fun judge(page: Page): List<Verdict> {
        val verdicts = parseVerdicts(cloud(content { text(judgePrompt(page)) }).first, page)
        if (verdicts.isEmpty()) throw IllegalStateException("The answers could not be checked right now. Please try again.")
        return verdicts
    }

    private suspend fun cloud(prompt: Content): Pair<String, Source> {
        var last: Throwable? = null
        for (name in CLOUD_MODELS) {
            val model: GenerativeModel = ai.generativeModel(
                modelName = name,
                generationConfig = generationConfig { responseMimeType = "application/json" },
                onDeviceConfig = OnDeviceConfig(mode = InferenceMode.ONLY_IN_CLOUD),
            )
            try {
                val response = withTimeout(45_000) { model.generateContent(prompt) }
                val text = response.text.orEmpty()
                if (text.isNotBlank()) return text to response.inferenceSource.toSource()
            } catch (error: Throwable) {
                last = error
            }
        }
        throw IllegalStateException(friendly(last))
    }

    private fun InferenceSource?.toSource() = if (this == InferenceSource.ON_DEVICE) Source.ON_DEVICE else Source.CLOUD

    private fun friendly(error: Throwable?): String {
        val message = error?.message.orEmpty().lowercase()
        return when {
            "unable to resolve host" in message || "network" in message -> "You are offline. Connect to the internet and try again."
            "quota" in message || "429" in message || "busy" in message || "overloaded" in message ->
                "The service is busy right now. Please try again in a minute."
            else -> "Something went wrong. Please try again."
        }
    }
}
