package app.nextmovie.ui

import app.nextmovie.i18n.t
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.nextmovie.data.Round
import kotlinx.coroutines.launch

/** Family Swipe (Premium): everyone votes yes/no on the same titles; perfect matches are what everyone said yes to. */
@Composable
fun FamilySwipeScreen(app: AppState) {
    val store = app.store
    val scope = rememberCoroutineScope()
    val chosen = remember { mutableStateListOf<Int>().apply { addAll(store.members.map { it.id }) } }
    var round by remember { mutableStateOf<Round?>(null) }
    var voter by remember { mutableStateOf(0) }
    var index by remember { mutableStateOf(0) }
    var matches by remember { mutableStateOf<List<String>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val voters = store.members.filter { it.id in chosen }

    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(t("Family Swipe"), style = MaterialTheme.typography.headlineMedium)
        val r = round
        when {
            matches != null -> {
                Text(if (matches!!.isEmpty()) t("No perfect match this round. Try another!") else t("Everyone said yes to:"), style = MaterialTheme.typography.titleMedium)
                matches!!.forEach { Text("🎉 $it", fontSize = 18.sp) }
                Button(onClick = { round = null; matches = null; voter = 0; index = 0 }) { Text(t("New round")) }
            }
            r == null -> {
                Text(t("Who's voting?"), color = MaterialTheme.colorScheme.onSurfaceVariant)
                store.members.forEach { m ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = m.id in chosen, onCheckedChange = { if (it) chosen.add(m.id) else chosen.remove(m.id) })
                        Text("${m.avatar ?: "🙂"} ${m.name}")
                    }
                }
                Button(enabled = chosen.size >= 2 && !busy, onClick = {
                    busy = true
                    scope.launch { runCatching { store.call { it.startRound(chosen.toList()) } }.onSuccess { round = it }.onFailure { error = it.message }; busy = false }
                }, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text(t("Start round")) }
            }
            else -> {
                val member = voters.getOrNull(voter)
                val movie = r.candidates.getOrNull(index)
                if (member == null || movie == null) {
                    LaunchedEffect(Unit) { matches = runCatching { store.call { it.matches(r.sessionId) } }.getOrDefault(emptyList()) }
                    CircularProgressIndicator()
                } else {
                    Text("${member.avatar ?: "🙂"} ${member.name}’s turn · ${index + 1} of ${r.candidates.size}", style = MaterialTheme.typography.titleMedium)
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Card).padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Poster(movie.posterUrl(500), movie.displayTitle, Modifier.width(220.dp))
                        Text(movie.displayTitle, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
                        movie.year?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        fun vote(yes: Boolean) {
                            scope.launch { runCatching { store.call { it.vote(r.sessionId, member.id, movie.id, yes) } } }
                            if (index + 1 < r.candidates.size) index++ else { index = 0; voter++ }
                        }
                        OutlinedButton(onClick = { vote(false) }, modifier = Modifier.weight(1f).height(56.dp)) { Text(t("👎 No")) }
                        Button(onClick = { vote(true) }, modifier = Modifier.weight(1f).height(56.dp)) { Text(t("👍 Yes")) }
                    }
                }
            }
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
    }
}
