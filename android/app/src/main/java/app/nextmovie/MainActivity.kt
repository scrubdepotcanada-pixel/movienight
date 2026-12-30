package app.nextmovie

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import app.nextmovie.i18n.Lang
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import app.nextmovie.billing.Billing
import app.nextmovie.data.SessionStore
import app.nextmovie.ui.AppRoot
import app.nextmovie.ui.NextMovieTheme

@OptIn(ExperimentalComposeUiApi::class)
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as NextMovieApp
        setContent {
            NextMovieTheme {
                // Test tags are visible to UI Automator (release-build emulator test); no effect for users.
                // Persian reads right to left.
                CompositionLocalProvider(LocalLayoutDirection provides if (Lang.rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                    Surface(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) { AppRoot(app.store, app.billing) }
                }
            }
        }
    }
}
