package app.nextmovie.ui

import app.nextmovie.i18n.t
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.nextmovie.data.Genre
import app.nextmovie.data.MediaKind
import app.nextmovie.data.Member
import app.nextmovie.data.Movie
import app.nextmovie.data.NewMember
import app.nextmovie.data.genresFor
import app.nextmovie.data.ratingLabel
import kotlinx.coroutines.launch

/** One profile's picks: what they chose, and the results (early picks while the AI works). */
data class PickSession(
    val member: Member, val kind: MediaKind, val favorites: List<Movie>, val genre: Genre?, val mood: String? = null,
    val movies: List<Movie> = emptyList(), val early: List<Movie> = emptyList(), val loading: Boolean = true, val error: String? = null,
)

fun AppState.memberFor(id: Int): Member? = if (id == 0) Member.wholeFamily(store.members) else store.members.firstOrNull { it.id == id }

/** Who's watching: Whole Family, each profile, add a profile, and Family Swipe. */
@Composable
fun PickScreen(app: AppState, nav: NavHostController) {
    val store = app.store
    var adding by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val like = store.likeThis
    LaunchedEffect(store.session?.token) { runCatching { store.members = store.call { it.members() } } }
    // One profile: "More like this" opens it straight away.
    LaunchedEffect(like, store.members) {
        if (like != null && store.members.size == 1) nav.navigate("picker/${store.members[0].id}")
    }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text(t("Who's watching?"), style = MaterialTheme.typography.headlineMedium) }
        like?.let { (movie, _) ->
            item {
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Purple.copy(alpha = 0.18f)).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Poster(movie.posterUrl(185), movie.displayTitle, Modifier.size(46.dp, 69.dp))
                    Column(Modifier.weight(1f)) {
                        Text("More like ${movie.displayTitle}", style = MaterialTheme.typography.titleMedium)
                        Text(t("Tap who's watching to pick 2 more with it."), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    TextButton(onClick = { store.likeThis = null }) { Text(t("Cancel")) }
                }
            }
        }
        if (store.members.isNotEmpty()) item { ProfileRow(Member.wholeFamily(store.members), t("Whole Family")) { nav.navigate("picker/0") } }
        items(store.members, key = { it.id }) { member -> ProfileRow(member, member.name) { nav.navigate("picker/${member.id}") } }
        item {
            OutlinedButton(onClick = {
                val limit = store.premium?.memberLimit
                if (limit != null && store.members.size >= limit) error = t("Free accounts can have %1\$s profiles. Premium adds more.", limit) else adding = true
            }, modifier = Modifier.fillMaxWidth().height(48.dp).testTag("create-profile")) { Text(if (store.members.isEmpty()) "Create a profile" else "Add a profile") }
        }
        if (store.members.size >= 2) item {
            Button(onClick = { if (store.isPremium) nav.navigate("swipe") else nav.navigate("premium") }, modifier = Modifier.fillMaxWidth().height(48.dp)) {
                Text(if (store.isPremium) "👆  " + t("Family Swipe") else "👆  " + t("Family Swipe") + " · Premium")
            }
        }
        error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
    }
    if (adding) NewProfileDialog(onDismiss = { adding = false }) { profile ->
        scope.launch {
            runCatching { store.call { it.addMember(profile) } }
                .onSuccess { store.members = store.members + it; adding = false }
                .onFailure { error = it.message; adding = false }
        }
    }
}

@Composable
private fun ProfileRow(member: Member, name: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Card).clickable(onClick = onClick).padding(14.dp).testTag("profile-$name"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(member.avatar ?: "🙂", fontSize = 32.sp)
        Column { Text(name, style = MaterialTheme.typography.titleMedium); Text(t(ratingLabel(member.effectiveMaxRating)), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
private fun NewProfileDialog(onDismiss: () -> Unit, onSave: (NewMember) -> Unit) {
    var name by remember { mutableStateOf("") }
    var age by remember { mutableStateOf("") }
    var rating by remember { mutableStateOf<String?>(null) }
    val avatars = listOf("🦊", "🐼", "🦁", "🐸", "🐙", "🦄", "🐯", "🐨")
    var avatar by remember { mutableStateOf(avatars.first()) }
    val effective = rating ?: Member.defaultRating(age.toIntOrNull())
    AlertDialog(onDismissRequest = onDismiss, title = { Text(t("New profile")) }, text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(name, { name = it.take(30) }, label = { Text(t("Name")) }, singleLine = true, modifier = Modifier.testTag("profile-name"))
            OutlinedTextField(age, { age = it.filter(Char::isDigit).take(2) }, label = { Text(t("Age (optional)")) }, singleLine = true)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                avatars.forEach { a -> Text(a, fontSize = 28.sp, modifier = Modifier.clip(CircleShape).border(2.dp, if (a == avatar) Purple else Color.Transparent, CircleShape).clickable { avatar = a }.padding(4.dp)) }
            }
            Text(t("Highest rating: %1\$s", t(ratingLabel(effective))), fontSize = 13.sp)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("G", "PG", "PG-13", "R", "ALL").forEach { r -> FilterChip(selected = effective == r, onClick = { rating = r }, label = { Text(t(ratingLabel(r))) }) }
            }
        }
    }, confirmButton = {
        TextButton(onClick = { onSave(NewMember(name.trim(), avatar, age.toIntOrNull(), effective)) }, enabled = name.isNotBlank()) { Text(t("Save")) }
    }, dismissButton = { TextButton(onClick = onDismiss) { Text(t("Cancel")) } })
}

/** Pick 3: posters by genre, Movies or Shows, or describe a mood. */
@Composable
fun PickerScreen(app: AppState, nav: NavHostController, memberId: Int) {
    val store = app.store
    val member = app.memberFor(memberId) ?: return
    val like = store.likeThis
    var kind by remember { mutableStateOf(like?.second ?: MediaKind.MOVIE) }
    var genre by remember { mutableStateOf(like?.let { l -> genresFor(l.second).firstOrNull { it.id in (l.first.genreIds ?: emptyList()) } }) }
    val selected = remember { mutableStateListOf<Movie>().apply { like?.first?.let { add(it) } } }
    val grid = remember { mutableStateListOf<Movie>() }
    var page by remember { mutableStateOf(1) }
    var loading by remember { mutableStateOf(false) }
    var mood by remember { mutableStateOf<String?>(null) }
    val preselected = like?.first
    LaunchedEffect(Unit) { if (like != null) store.likeThis = null }

    LaunchedEffect(kind, genre, page) {
        loading = true
        runCatching { store.call { it.popularGrid(kind, page, member.effectiveMaxRating, genre?.id) } }.onSuccess { next ->
            if (page == 1) grid.clear()
            grid.addAll(next.distinctBy { it.id }.filter { m -> grid.none { it.id == m.id } })
            preselected?.takeIf { kind == like?.second }?.let { p -> grid.removeAll { it.id == p.id }; grid.add(0, p) }
        }
        loading = false
    }

    fun start(moodText: String? = null) {
        val key = member.id.toString()
        app.results[key] = PickSession(member, kind, selected.toList(), genre, moodText)
        nav.navigate("results/${member.id}")
    }

    Column(Modifier.fillMaxSize()) {
        LazyVerticalGrid(GridCells.Adaptive(104.dp), Modifier.weight(1f), contentPadding = PaddingValues(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).border(2.dp, Purple, RoundedCornerShape(20.dp)).padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("🍿", fontSize = 36.sp)
                        Column {
                            Text("Pick 3 ${if (kind == MediaKind.SHOW) "shows" else "movies"} ${member.name} loves", style = MaterialTheme.typography.titleMedium)
                            Text(t("Tap the posters below. We’ll find what to watch next."), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    preselected?.let { Text("✨ More like ${it.displayTitle} · already picked. Pick 2 more you love.", color = Purple, fontSize = 13.sp) }
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        listOf(MediaKind.MOVIE to t("Movies"), MediaKind.SHOW to t("Shows")).forEachIndexed { i, (k, label) ->
                            SegmentedButton(selected = kind == k, onClick = { if (kind != k) { kind = k; genre = null; page = 1; selected.clear() } },
                                shape = SegmentedButtonDefaults.itemShape(i, 2)) { Text(label) }
                        }
                    }
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(selected = genre == null, onClick = { genre = null; page = 1 }, label = { Text(t("All")) })
                        genresFor(kind).forEach { g -> FilterChip(selected = genre?.id == g.id, onClick = { genre = g; page = 1 }, label = { Text(t(g.name)) }) }
                    }
                    TextButton(onClick = { mood = "" }) { Text(t("✨ Describe a mood instead")) }
                }
            }
            items(grid, key = { it.id }) { movie ->
                val isSelected = selected.any { it.id == movie.id }
                Box(Modifier.clip(RoundedCornerShape(10.dp)).border(3.dp, if (isSelected) Purple else Color.Transparent, RoundedCornerShape(10.dp))
                    .clickable { if (isSelected) selected.removeAll { it.id == movie.id } else if (selected.size < 5) selected.add(movie) }.testTag("poster-tile")) {
                    Poster(movie.posterUrl(), movie.displayTitle)
                    if (isSelected) Text("✓", color = Color.White, modifier = Modifier.align(Alignment.TopEnd).padding(6.dp).clip(CircleShape).background(Purple).padding(horizontal = 7.dp))
                }
            }
            item(span = { GridItemSpan(maxLineSpan) }) {
                Box(Modifier.fillMaxWidth().padding(12.dp), contentAlignment = Alignment.Center) {
                    if (loading) CircularProgressIndicator() else OutlinedButton(onClick = { page++ }) { Text(t("Show more")) }
                }
            }
        }
        Row(Modifier.fillMaxWidth().background(Background).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (selected.size <= 3) t("%1\$s of 3 picks", selected.size) else t("%1\$s picks", selected.size), modifier = Modifier.weight(1f))
            Button(onClick = { start() }, enabled = selected.size >= 3, modifier = Modifier.testTag("find-recommendations")) {
                Text(if (selected.size >= 3) t("Find picks") else t("Pick %1\$s more", 3 - selected.size))
            }
        }
    }
    mood?.let { text ->
        AlertDialog(onDismissRequest = { mood = null }, title = { Text(t("Describe a mood")) }, text = {
            OutlinedTextField(text, { mood = it.take(200) }, placeholder = { Text(t("Funny but not dumb, under 2 hours")) })
        }, confirmButton = { TextButton(onClick = { val m = text.trim(); mood = null; if (m.isNotEmpty()) start(m) }, enabled = text.isNotBlank()) { Text(t("Find picks")) } },
            dismissButton = { TextButton(onClick = { mood = null }) { Text(t("Cancel")) } })
    }
}
