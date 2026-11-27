package app.pagetogether

/** Turns an AI call failure into a message a parent can act on. */
fun friendly(error: Throwable?): String {
    // The SDK wraps the network error, so look through every cause, not only the top message.
    val chain = generateSequence(error) { it.cause }.take(8).toList()
    val message = chain.joinToString(" ") { it.message.orEmpty() }.lowercase()
    return when {
        chain.any { it is java.io.IOException } || "unable to resolve host" in message || "network" in message ->
            "You are offline. Connect to the internet and try again."
        "quota" in message || "429" in message || "busy" in message || "overloaded" in message ->
            "The service is busy right now. Please try again in a minute."
        else -> "Something went wrong. Please try again."
    }
}
