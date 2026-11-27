package app.pagetogether

import java.net.UnknownHostException
import org.junit.Assert.assertEquals
import org.junit.Test

class ErrorsTest {
    private val offline = "You are offline. Connect to the internet and try again."

    @Test fun aNetworkErrorWrappedBySdkSaysOffline() {
        val wrapped = RuntimeException("Something unexpected happened.", IllegalStateException("call failed", UnknownHostException("firebasevertexai.googleapis.com")))
        assertEquals(offline, friendly(wrapped))
    }

    @Test fun aQuotaErrorSaysBusy() {
        assertEquals("The service is busy right now. Please try again in a minute.", friendly(RuntimeException("Resource exhausted: quota exceeded (429)")))
    }

    @Test fun anythingElseIsAPlainRetryMessage() {
        assertEquals("Something went wrong. Please try again.", friendly(RuntimeException("bad response")))
        assertEquals("Something went wrong. Please try again.", friendly(null))
    }
}
