package app.pagetogether

import android.app.Application
import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

class PageTogetherApp : Application() {
    override fun onCreate() {
        super.onCreate()
        val app = FirebaseApp.initializeApp(this) ?: return
        // Firebase AI Logic only answers apps that pass App Check. This build is shared as an APK (not through
        // Google Play), so it uses the debug provider with a secret registered for this project.
        val secret = BuildConfig.APPCHECK_DEBUG_SECRET
        if (secret.isNotEmpty()) {
            getSharedPreferences("com.google.firebase.appcheck.debug.store.${app.persistenceKey}", Context.MODE_PRIVATE)
                .edit()
                .putString("com.google.firebase.appcheck.debug.DEBUG_SECRET", secret)
                .apply()
        }
        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
    }
}
