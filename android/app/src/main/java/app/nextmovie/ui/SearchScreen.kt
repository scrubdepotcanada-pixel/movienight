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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.data.MediaKind
import app.nextmovie.data.Movie
import app.nextmovie.data.Provider
import app.nextmovie.data.SavedPick
import app.nextmovie.data.TitleDetails
import app.nextmovie.data.WatchProviders
import coil.compose.AsyncImage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

/** Search any movie or show and see where to watch it. */
@Composable
fun SearchScreen(app: AppState, nav: NavHostController) {
    var query by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf(MediaKind.MOVIE) }
    var results by remember { mutableStateOf<List<Movie>>(emptyList()) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(query, kind) {
        if (query.trim().length < 2) { results = emptyList(); return@LaunchedEffect }
        delay(350)
        busy = true
        results = runCatching { app.store.call { it.search(query, kind) } }.getOrDefault(emptyList()).distinctBy { it.id }
        busy = false
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text(t("Where to watch"), style = MaterialTheme.typography.headlineMedium)
            OutlinedTextField(query, { query = it }, placeholder = { Text(t("Search movies or shows")) }, singleLine = true,
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp).testTag("search-field"))
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(top = 8.dp)) {
                listOf(MediaKind.MOVIE to t("Movies"), MediaKind.SHOW to t("Shows")).forEachIndexed { i, (k, l) ->
                    SegmentedButton(selected = kind == k, onClick = { kind = k }, shape = SegmentedButtonDefaults.itemShape(i, 2)) { Text(l) }
                }
            }
            if (busy) CircularProgressIndicator(Modifier.padding(16.dp))
        }
        items(results, key = { it.id }) { m ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Card).clickable { nav.openTitle(m, kind) }.padding(10.dp).testTag("search-result"),
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Poster(m.posterUrl(185), m.displayTitle, Modifier.width(60.dp))
                Column { Text(m.displayTitle, style = MaterialTheme.typography.titleMedium); m.year?.let { Text(it, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
            }
        }
    }
}

/** A title's details: what it's about, where to watch it, trailer, save, and "More like this". */
@Composable
fun TitleScreen(app: AppState, nav: NavHostController, id: Int, kind: MediaKind, name: String) {
    val store = app.store
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var details by remember { mutableStateOf<TitleDetails?>(null) }
    var providers by remember { mutableStateOf<WatchProviders?>(null) }
    var saved by remember { mutableStateOf(false) }
    LaunchedEffect(id) {
        launch { details = runCatching { store.call { it.details(id, kind) } }.getOrNull() }
        launch { providers = runCatching { store.call { it.whereToWatch(id, kind) } }.getOrNull() }
        launch { saved = runCatching { store.call { it.savedPicks() }.picks.any { it.id == id && it.kind == kind.api } }.getOrDefault(false) }
    }
    val d = details
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Poster(d?.posterPath?.let { "https://image.tmdb.org/t/p/w342$it" }, name, Modifier.width(120.dp))
                Column(Modifier.weight(1f)) {
                    Text(name, style = MaterialTheme.typography.headlineSmall)
                    Text(listOfNotNull(d?.releaseDate?.take(4), d?.certification, d?.runtime?.let { t("%1\$s min", it) },
                        d?.seasons?.let { if (it == 1) t("1 season") else t("%1\$s seasons", it) }, d?.voteAverage?.takeIf { it > 0 }?.let { "★ %.1f".format(it) }).joinToString(" · "),
                        fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    d?.genres?.takeIf { it.isNotEmpty() }?.let { Text(it.joinToString(" · "), fontSize = 13.sp) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                        OutlinedButton(onClick = { openInApp(context, d?.trailerUrl ?: "https://www.youtube.com/results?search_query=" + java.net.URLEncoder.encode("$name trailer", "UTF-8")) }) { Text(t("▶ Trailer")) }
                        OutlinedButton(onClick = {
                            val pick = SavedPick(id, name, kind.api); val was = saved; saved = !was
                            scope.launch { runCatching { store.call { if (was) it.removeSaved(pick) else it.save(pick) } }.onFailure { saved = was } }
                        }) { Text(if (saved) "♥ " + t("Saved") else "♡ " + t("Save")) }
                    }
                }
            }
        }
        d?.overview?.takeIf { it.isNotBlank() }?.let { item { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
        item {
            Button(onClick = {
                store.likeThis = Movie(id = id, title = name, posterPath = d?.posterPath, genreIds = d?.genreIds) to kind
                store.requestedTab = "pick"
            }, modifier = Modifier.fillMaxWidth().height(48.dp).testTag("more-like-this")) { Text("✨ " + if (kind == MediaKind.SHOW) t("More shows like this") else t("More movies like this")) }
        }
        val p = providers
        when {
            p == null -> item { CircularProgressIndicator() }
            p.flatrate.isNullOrEmpty() && p.rent.isNullOrEmpty() && p.buy.isNullOrEmpty() -> item {
                Text(upcomingText(d, kind) ?: t("Not available to stream, rent or buy in %1\$s right now.", store.country), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            else -> {
                listOf(t("Stream · included with a subscription") to p.flatrate, t("Rent") to p.rent, t("Buy") to p.buy).forEach { (label, list) ->
                    if (!list.isNullOrEmpty()) item { ProviderGroup(label, list) }
                }
            }
        }
        if (kind == MediaKind.MOVIE && d?.inTheaters == true) item { NearbyTheaters(store, name) }
        item { JustWatchCredit() }
        d?.director?.let { item { Text(if (kind == MediaKind.SHOW) t("Created by %1\$s", it) else t("Directed by %1\$s", it), style = MaterialTheme.typography.titleSmall) } }
        d?.cast?.takeIf { it.isNotEmpty() }?.let { cast -> item { Text(t("Cast: %1\$s", cast.joinToString(", ") { it.name }), fontSize = 13.sp) } }
    }
}

private fun upcomingText(d: TitleDetails?, kind: MediaKind): String? {
    d ?: return null
    val today = LocalDate.now().toString()
    val next = d.nextAirDate ?: d.releaseDate ?: return null
    val network = d.networks?.take(2)?.joinToString(", ")
    if (next >= today) return "📅 " + t("Coming soon") + " · " + if (kind == MediaKind.MOVIE) t("In theaters %1\$s", next)
        else network?.let { t("Premieres %1\$s on %2\$s", next, it) } ?: t("Premieres %1\$s", next)
    val released = d.releaseDate ?: return null
    return if (runCatching { LocalDate.parse(released).plusDays(30) >= LocalDate.now() }.getOrDefault(false))
        "✨ " + (network?.let { t("Premiered %1\$s on %2\$s", released, it) } ?: t("Released %1\$s", released)) + ". " + t("Where to watch isn’t listed yet. Check back soon.") else null
}

@Composable
private fun ProviderGroup(label: String, providers: List<Provider>) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, style = MaterialTheme.typography.titleSmall)
        providers.forEach { p ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Card).padding(10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                AsyncImage(model = p.logoUrl, contentDescription = null, modifier = Modifier.size(32.dp).clip(RoundedCornerShape(8.dp)))
                Text(p.providerName, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}
