package app.nextmovie.ui

import app.nextmovie.i18n.t
import android.app.Activity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.ads.BannerAds
import app.nextmovie.ads.ResultsBanner
import app.nextmovie.ads.RewardedAds
import app.nextmovie.data.EarlyPicks
import app.nextmovie.data.Movie
import app.nextmovie.data.SavedPick
import app.nextmovie.data.TitleDetails
import app.nextmovie.data.adsEligible
import kotlinx.coroutines.launch
import java.util.UUID

private enum class Filter(val id: String, val label: String) { RUNTIME("runtime", "Runtime"), RATING("rating", "Rating") }

@Composable
fun ResultsScreen(app: AppState, nav: NavHostController, memberId: Int) {
    val store = app.store
    val key = memberId.toString()
    val session = app.results[key] ?: return
    val activity = LocalContext.current as Activity
    val scope = rememberCoroutineScope()
    val savedIds = remember { mutableStateMapOf<Int, Boolean>() }
    val hidden = remember { mutableStateMapOf<Int, Boolean>() }
    val details = remember { mutableStateMapOf<Int, TitleDetails>() }
    val sessionId = remember { UUID.randomUUID() }
    var unlocked by remember { mutableStateOf(setOf<String>()) }
    var maxMinutes by remember { mutableStateOf(0) }
    var minScore by remember { mutableStateOf(0) }
    var editing by remember { mutableStateOf<Filter?>(null) }
    var offer by remember { mutableStateOf<Filter?>(null) }
    var adMessage by remember { mutableStateOf<String?>(null) }
    val premium = store.isPremium
    val eligible = adsEligible(session.member, store.premium)
    val access = if (premium) Filter.entries.map { it.id }.toSet() else unlocked

    LaunchedEffect(session.favorites, session.mood) {
        if (!session.loading) return@LaunchedEffect
        val familyCap = if (session.member.isWholeFamily) session.member.effectiveMaxRating else null
        val profile = if (session.member.isWholeFamily) null else session.member.id
        runCatching {
            if (session.mood != null) store.call { it.moodPicks(session.mood, session.kind, profile, familyCap) }.movies
            else {
                val final = store.call { api ->
                    api.recommendations(session.kind, session.favorites, profile, session.genre, session.member.serviceIds, familyCap,
                        onEarly = { early -> app.results[key]?.let { app.results[key] = it.copy(early = early.distinctBy { m -> m.id }) } })
                }.movies.distinctBy { it.id }
                val early = app.results[key]?.early.orEmpty()
                if (early.isEmpty()) final else EarlyPicks.merge(early, final)
            }
        }.onSuccess { movies -> app.results[key]?.let { app.results[key] = it.copy(movies = movies.distinctBy { m -> m.id }, early = emptyList(), loading = false) } }
            .onFailure { e -> app.results[key]?.let { s -> val early = s.early
                app.results[key] = s.copy(movies = early, early = emptyList(), loading = false, error = if (early.isEmpty()) e.message else null) } }
    }
    LaunchedEffect(Unit) {
        runCatching { store.call { it.savedPicks() }.picks.filter { it.kind == session.kind.api }.forEach { savedIds[it.id] = true } }
        if (eligible) runCatching { store.call { it.rewards(session.member.id, sessionId) } }.onSuccess { if (it.day == java.time.LocalDate.now().toString()) unlocked = it.unlocked.toSet() }
    }
    // Runtime needs details; load them only once that filter is on.
    LaunchedEffect(maxMinutes, session.movies) {
        if (maxMinutes == 0) return@LaunchedEffect
        session.movies.filter { it.id !in details }.forEach { m -> runCatching { details[m.id] = store.call { it.details(m.id, session.kind) } } }
    }

    val current = app.results[key] ?: session
    val showing = (if (current.loading && current.early.isNotEmpty()) current.early else current.movies).filter { hidden[it.id] != true }
        .filter { m -> maxMinutes == 0 || Filter.RUNTIME.id !in access || (details[m.id]?.runtime ?: 0).let { it == 0 || it <= maxMinutes } }
        .filter { m -> minScore == 0 || Filter.RATING.id !in access || (m.voteAverage ?: 0.0) >= minScore }
        .let { list -> if (current.loading || current.movies.isEmpty()) list else {
            val onServices = list.filter { it.streams(current.member.serviceIds) }
            onServices + (list - onServices.toSet())
        } }.distinctBy { it.id }

    if (current.loading && current.early.isEmpty()) {
        Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("🍿", fontSize = 64.sp)
            Text(if (current.kind.api == "show") t("Finding %1\$s’s perfect shows…", current.member.name) else t("Finding %1\$s’s perfect movies…", current.member.name), style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
            Text(current.mood?.let { t("For the mood “%1\$s”", it) } ?: t("Based on %1\$s", current.favorites.take(3).joinToString(", ") { it.displayTitle }), textAlign = TextAlign.Center,
                color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(8.dp))
            CircularProgressIndicator(Modifier.padding(16.dp))
        }
        return
    }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Text(t("Top picks for %1\$s", current.member.name), style = MaterialTheme.typography.headlineSmall, modifier = Modifier.testTag("results-header"))
            Text(current.mood?.let { t("For the mood “%1\$s”", it) } ?: t("Because you liked %1\$s", current.favorites.take(3).joinToString(", ") { it.displayTitle }),
                color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
            current.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Filter.entries.forEach { f ->
                    val value = when (f) { Filter.RUNTIME -> maxMinutes.takeIf { it > 0 }?.let { t("≤ %1\$s min", it) }; Filter.RATING -> minScore.takeIf { it > 0 }?.let { "$it+" } }
                    FilterChip(selected = value != null && f.id in access, onClick = {
                        when {
                            f.id in access -> editing = f
                            eligible && RewardedAds.available -> offer = f
                            else -> nav.navigate("premium")
                        }
                    }, label = { Text((if (f.id in access) "" else "🔒 ") + (value?.takeIf { f.id in access } ?: t(f.label))) })
                }
            }
        }
        if (current.loading) item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).border(1.5.dp, androidx.compose.ui.graphics.Color(0x99FFD54F), RoundedCornerShape(20.dp)).padding(12.dp).testTag("ai-pending")) {
                Text(t("★ YOUR NEXT WATCH"), color = androidx.compose.ui.graphics.Color(0xFFFFD54F), fontSize = 12.sp)
                Column(Modifier.fillMaxWidth().heightIn(min = 320.dp).padding(8.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("✨", fontSize = 40.sp)
                    Text(t("Matching your taste…"), style = MaterialTheme.typography.titleMedium)
                    Text(t("Finding picks made for you from what you chose. The ones below are ready to browse."), textAlign = TextAlign.Center,
                        fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        val card: @Composable (Movie) -> Unit = { movie ->
            val featured = !current.loading && movie == showing.first()
            ResultCard(movie, featured, saved = savedIds[movie.id] == true, onSave = {
                scope.launch {
                    val pick = SavedPick(movie.id, movie.displayTitle, current.kind.api)
                    val was = savedIds[movie.id] == true
                    savedIds[movie.id] = !was
                    runCatching { store.call { if (was) it.removeSaved(pick) else it.save(pick) } }.onFailure { savedIds[movie.id] = was }
                }
            }, onRate = { liked ->
                hidden[movie.id] = true
                if (!current.member.isWholeFamily) scope.launch { runCatching { store.call { it.rate(movie, liked, current.member.id, current.kind, current.genre?.id?.toString() ?: "for-you") } } }
            }, onPass = { hidden[movie.id] = true }, onDetails = { nav.openTitle(movie, current.kind) })
                }
        // One banner after the 3rd pick, for the same free audiences as rewarded ads.
        items(showing.take(3), key = { it.id }) { card(it) }
        if (eligible && BannerAds.available && showing.size > 3) item(key = "banner") { ResultsBanner(childDirected = current.member.isWholeFamily) }
        items(showing.drop(3), key = { it.id }) { card(it) }
        if (!current.loading && showing.isEmpty()) item { Text(t("No picks match these filters. Try clearing them."), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        item { JustWatchCredit() }
    }

    offer?.let { f ->
        AlertDialog(onDismissRequest = { offer = null }, title = { Text(t("Unlock %1\$s today", t(f.label))) },
            text = { Text(t("Watch a short ad to use the %1\$s filter for the rest of today. Premium removes ads and unlocks every filter.", t(f.label))) },
            confirmButton = { TextButton(onClick = {
                offer = null
                scope.launch {
                    when (RewardedAds.show(activity, childDirected = current.member.isWholeFamily)) {
                        RewardedAds.Result.GRANTED -> runCatching { store.call { it.rewards(current.member.id, sessionId, earned = f.id) } }
                            .onSuccess { unlocked = it.unlocked.toSet(); editing = f }.onFailure { adMessage = it.message }
                        RewardedAds.Result.CLOSED -> adMessage = t("Finish the ad to unlock %1\$s.", t(f.label))
                        RewardedAds.Result.UNAVAILABLE -> adMessage = t("No ad is available right now. Try again later or go Premium.")
                    }
                }
            }, modifier = Modifier.testTag("watch-ad")) { Text(t("Watch a short ad to unlock")) } },
            dismissButton = { TextButton(onClick = { offer = null; nav.navigate("premium") }) { Text(t("See Premium")) } })
    }
    editing?.let { f ->
        AlertDialog(onDismissRequest = { editing = null }, title = { Text(t(f.label)) }, text = {
            Column {
                if (f == Filter.RUNTIME) {
                    Text(if (maxMinutes == 0) t("Any length") else t("Up to %1\$s minutes", maxMinutes))
                    Slider(value = maxMinutes.toFloat(), onValueChange = { maxMinutes = (it / 10).toInt() * 10 }, valueRange = 0f..180f)
                } else {
                    Text(if (minScore == 0) t("Any rating") else t("%1\$s/10 and up", minScore))
                    Slider(value = minScore.toFloat(), onValueChange = { minScore = it.toInt() }, valueRange = 0f..9f, steps = 8)
                }
            }
        }, confirmButton = { TextButton(onClick = { editing = null }) { Text(t("Done")) } })
    }
    adMessage?.let { AlertDialog(onDismissRequest = { adMessage = null }, text = { Text(it) }, confirmButton = { TextButton(onClick = { adMessage = null }) { Text(t("OK")) } }) }
}

@Composable
private fun ResultCard(movie: Movie, featured: Boolean, saved: Boolean, onSave: () -> Unit, onRate: (Boolean) -> Unit, onPass: () -> Unit, onDetails: () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Card)
        .then(if (featured) Modifier.border(1.5.dp, Purple, RoundedCornerShape(18.dp)) else Modifier).padding(12.dp)) {
        if (featured) Text(t("★ Your next watch"), color = Purple, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(bottom = 8.dp))
        Row(Modifier.clickable(onClick = onDetails), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Poster(movie.posterUrl(), movie.displayTitle, Modifier.width(if (featured) 130.dp else 96.dp))
            Column(Modifier.weight(1f)) {
                Text(movie.displayTitle, style = MaterialTheme.typography.titleMedium)
                Text(listOfNotNull(movie.year, movie.certification, movie.voteAverage?.takeIf { it > 0 }?.let { "★ %.1f".format(it) }).joinToString(" · "),
                    fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                movie.reason?.let { Text(it, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp)) }
                movie.providers?.flatrate?.takeIf { it.isNotEmpty() }?.let { p ->
                    Text(t("Stream on %1\$s", p.take(3).joinToString(", ") { it.providerName }), fontSize = 12.sp, color = androidx.compose.ui.graphics.Color(0xFF86EFAC), modifier = Modifier.padding(top = 6.dp))
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = { onRate(true) }, contentPadding = PaddingValues(horizontal = 10.dp)) { Text(t("👍 Liked"), fontSize = 12.sp) }
            OutlinedButton(onClick = { onRate(false) }, contentPadding = PaddingValues(horizontal = 10.dp)) { Text("👎", fontSize = 12.sp) }
            OutlinedButton(onClick = onPass, contentPadding = PaddingValues(horizontal = 10.dp)) { Text("🚫", fontSize = 12.sp) }
            Box(Modifier.weight(1f))
            TextButton(onClick = onSave, modifier = Modifier.testTag("save-heart")) { Text(if (saved) "♥ " + t("Saved") else "♡ " + t("Save")) }
        }
    }
}
