package app.nextmovie.ui

import app.nextmovie.i18n.t
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import android.content.Context
import android.net.Uri
import coil.compose.AsyncImage

val Purple = Color(0xFFA855F7)
val Pink = Color(0xFFEC4899)
val Background = Color(0xFF0A0A1A)
val Card = Color(0xFF16162A)

private val colors = darkColorScheme(
    primary = Purple, onPrimary = Color.White, secondary = Pink, background = Background, surface = Background,
    surfaceVariant = Card, onSurface = Color.White, onBackground = Color.White, onSurfaceVariant = Color(0xFFB8B8D0),
)

@Composable
fun NextMovieTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = colors, content = content)

@Composable
fun Poster(url: String?, title: String, modifier: Modifier = Modifier) {
    if (url != null) {
        AsyncImage(model = url, contentDescription = title, contentScale = ContentScale.Crop,
            modifier = modifier.aspectRatio(2f / 3f).clip(RoundedCornerShape(10.dp)))
    } else {
        Text(title, textAlign = TextAlign.Center, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = modifier.aspectRatio(2f / 3f).clip(RoundedCornerShape(10.dp)).background(Card).padding(8.dp))
    }
}

/** Opens a page in an in-app browser tab (Chrome Custom Tab), so people stay in Next Movie. */
fun openInApp(context: Context, url: String) {
    CustomTabsIntent.Builder()
        .setDefaultColorSchemeParams(CustomTabColorSchemeParams.Builder().setToolbarColor(0xFF0A0A1A.toInt()).build())
        .setShowTitle(true).build()
        .launchUrl(context, Uri.parse(url))
}

/** TMDB and JustWatch credits (required by their terms). */
@Composable
fun DataAttribution(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Column(modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(t("TMDB"), color = Color(0xFF01B4E4), fontSize = 16.sp, style = MaterialTheme.typography.titleMedium)
        Text(t("This product uses the TMDB API but is not endorsed or certified by TMDB."), fontSize = 11.sp, textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row { Text(t("Streaming availability data provided by JustWatch."), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        androidx.compose.material3.TextButton(onClick = { openInApp(context, "https://www.justwatch.com") }) { Text(t("JustWatch"), fontSize = 12.sp) }
    }
}

@Composable
fun JustWatchCredit() {
    val context = LocalContext.current
    androidx.compose.material3.TextButton(onClick = { openInApp(context, "https://www.justwatch.com") }) {
        Text(t("Streaming data: JustWatch"), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
