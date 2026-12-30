package app.nextmovie.ui

import app.nextmovie.i18n.t
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.data.HomeFeed
import app.nextmovie.data.HomeTitle
import app.nextmovie.data.Member
import coil.compose.AsyncImage
import java.net.URLEncoder

private val HOME_TABS = listOf("for-you" to "Popular", "movies" to "Movies", "shows" to "TV shows", "theaters" to "In theaters")

/** Home: tonight's pick, trending and what's in theaters near you (family-safe by default). */
@Composable
fun HomeScreen(app: AppState, nav: NavHostController) {
    val store = app.store
    var tab by remember { mutableStateOf("for-you") }
    val feeds = remember { mutableStateMapOf<String, HomeFeed>() }
    var failed by remember { mutableStateOf(false) }
    val cap = if (store.members.isEmpty()) "PG" else Member.wholeFamily(store.members).effectiveMaxRating

    LaunchedEffect(tab, cap, store.language) {
        failed = false
        runCatching { feeds[tab] = store.call { it.home(tab, cap) } }.onFailure { failed = feeds[tab] == null }
    }
    val feed = feeds[tab]
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item {
            Text(t("Next Movie"), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleMedium)
            Text(t("What are we watching tonight?"), style = MaterialTheme.typography.headlineMedium)
            Text(t("Less scrolling. More watching."), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                HOME_TABS.forEach { (id, label) ->
                    FilterChip(selected = tab == id, onClick = { tab = id }, label = { Text(t(label)) }, modifier = Modifier.testTag("home-tab-$id"))
                }
            }
        }
        when {
            feed == null && failed -> item { Text(t("Couldn’t load. Pull to try again later."), color = MaterialTheme.colorScheme.onSurfaceVariant) }
            feed == null -> item { Box(Modifier.fillMaxWidth().padding(40.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() } }
            tab == "theaters" -> {
                item {
                    Text(if (feed.worldwide == true) t("New in theaters") else t("Now playing in %1\$s", feed.region ?: store.country), style = MaterialTheme.typography.titleLarge)
                    Text(if (feed.showtimes != false) t("Tap Showtimes to see theaters and times near you.") else t("Here’s what’s playing in theaters now."),
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                items((listOfNotNull(feed.pick) + feed.trending).distinctBy { "${it.kind}-${it.id}" }, key = { "${it.kind}-${it.id}" }) { title -> TheaterRow(title, feed.showtimes != false, nav) }
            }
            else -> {
                feed.pick?.let { pick -> item { Hero(pick, nav) } }
                item {
                    Text(t("Trending now"), style = MaterialTheme.typography.titleLarge)
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        feed.trending.forEach { title ->
                            Column(Modifier.width(120.dp).clickable { nav.openTitle(title.asMovie(), title.mediaKind) }) {
                                Poster(title.posterUrl(), title.title)
                                Text(title.title, maxLines = 2, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                                title.year?.let { Text(it, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                            }
                        }
                    }
                }
                item {
                    Button(onClick = { nav.goTab("pick") }, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text(t("🍿  Pick 3 favorites → get picks made for you")) }
                }
            }
        }
        item { DataAttribution() }
    }
}

@Composable
private fun Hero(pick: HomeTitle, nav: NavHostController) {
    Box(Modifier.fillMaxWidth().height(260.dp).clip(RoundedCornerShape(20.dp)).clickable { nav.openTitle(pick.asMovie(), pick.mediaKind) }) {
        AsyncImage(model = pick.backdropUrl() ?: pick.posterUrl(500), contentDescription = pick.title, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xEE000000)))))
        Column(Modifier.align(Alignment.BottomStart).padding(16.dp)) {
            Text(t("✦ TONIGHT'S PICK"), fontSize = 11.sp, color = Color.White)
            Text(pick.title, style = MaterialTheme.typography.headlineSmall, color = Color.White)
            Text(listOfNotNull(pick.year, pick.certification).joinToString(" · "), color = Color(0xFFDDDDDD), fontSize = 13.sp)
        }
    }
}

@Composable
private fun TheaterRow(title: HomeTitle, showtimes: Boolean, nav: NavHostController) {
    val context = LocalContext.current
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Card).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Poster(title.posterUrl(185), title.title, Modifier.width(80.dp))
        Column(Modifier.weight(1f)) {
            Text(title.title, style = MaterialTheme.typography.titleMedium)
            Text(listOfNotNull(title.certification?.takeIf { it != "NR" }, title.releaseDate?.let { t("In theaters since %1\$s", it) }).joinToString(" · "),
                fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (showtimes) Button(onClick = {
                    openInApp(context, "https://www.google.com/search?q=" + URLEncoder.encode("${title.title} showtimes near me", "UTF-8"))
                }, modifier = Modifier.testTag("showtimes")) { Text(t("Showtimes"), fontSize = 12.sp) }
                OutlinedButton(onClick = { nav.openTitle(title.asMovie(), title.mediaKind) }) { Text(t("Details"), fontSize = 12.sp) }
            }
        }
    }
}
