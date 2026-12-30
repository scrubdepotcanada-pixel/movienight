package app.nextmovie.ui

import app.nextmovie.i18n.t
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.data.Alerts
import app.nextmovie.data.MediaKind
import app.nextmovie.data.Movie
import app.nextmovie.data.SavedPicksResponse
import kotlinx.coroutines.launch

/** Saved picks (synced with the website and iPhone), plus Premium streaming alerts. */
@Composable
fun SavedScreen(app: AppState, nav: NavHostController) {
    val store = app.store
    val scope = rememberCoroutineScope()
    var saved by remember { mutableStateOf<SavedPicksResponse?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(store.session?.token) { saved = runCatching { store.call { it.savedPicks() } }.onFailure { error = it.message }.getOrNull() }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text(t("Saved"), style = MaterialTheme.typography.headlineMedium) }
        item {
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(t("Streaming alerts"), style = MaterialTheme.typography.titleMedium)
                    Text(if (store.isPremium) (saved?.alerts?.regionName?.let { t("Email me when a saved title starts streaming in %1\$s.", it) } ?: t("Email me when a saved title starts streaming."))
                        else t("Premium: get an email when a saved title starts streaming."), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (store.isPremium && store.session?.isGuest == false) {
                    Switch(checked = saved?.alerts?.enabled == true, onCheckedChange = { on ->
                        saved = saved?.copy(alerts = (saved?.alerts ?: Alerts(false)).copy(enabled = on))
                        scope.launch { runCatching { store.call { it.setAlerts(on) } }.onFailure { error = it.message } }
                    })
                } else TextButton(onClick = { nav.navigate("premium") }) { Text(t("Premium")) }
            }
        }
        val picks = saved?.picks.orEmpty().distinctBy { "${it.kind}-${it.id}" }
        if (saved != null && picks.isEmpty()) item { Text(t("Tap ♡ on any pick to save it here."), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        items(picks, key = { "${it.kind}-${it.id}" }) { pick ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Card)
                .clickable { nav.openTitle(Movie(id = pick.id, title = pick.title), MediaKind.from(pick.kind)) }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(pick.title, style = MaterialTheme.typography.titleMedium)
                    pick.streamingOn?.takeIf { it.isNotEmpty() }?.let { Text(t("Stream on %1\$s", it.joinToString(", ")), fontSize = 12.sp, color = androidx.compose.ui.graphics.Color(0xFF86EFAC)) }
                }
                TextButton(onClick = {
                    saved = saved?.copy(picks = picks - pick)
                    scope.launch { runCatching { store.call { it.removeSaved(pick) } } }
                }) { Text(t("Remove")) }
            }
        }
        error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
    }
}
