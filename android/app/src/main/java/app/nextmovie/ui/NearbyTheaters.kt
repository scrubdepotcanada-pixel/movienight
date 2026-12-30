package app.nextmovie.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import app.nextmovie.data.SessionStore
import app.nextmovie.data.Theater
import app.nextmovie.i18n.t
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import java.net.URLEncoder
import kotlin.coroutines.resume

private sealed interface TheaterState {
    data object Idle : TheaterState
    data object Locating : TheaterState
    data object Denied : TheaterState
    data object Failed : TheaterState
    data class Found(val theaters: List<Theater>) : TheaterState
}

/** "In theaters near you": theaters up to 30 km away, closest first. Location is asked for only on tap. */
@Composable
fun NearbyTheaters(store: SessionStore, movie: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var state by remember { mutableStateOf<TheaterState>(TheaterState.Idle) }

    fun search() {
        state = TheaterState.Locating
        scope.launch {
            val location = currentLocation(context)
            state = if (location == null) TheaterState.Failed
            else runCatching { store.call { it.theaters(location.latitude, location.longitude) } }
                .map { TheaterState.Found(it.theaters) }.getOrDefault(TheaterState.Failed)
        }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) search() else state = TheaterState.Denied
    }

    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(t("In theaters near you"), style = MaterialTheme.typography.titleMedium)
        Text(t("Theaters up to 30 km away, closest first."), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        when (val s = state) {
            TheaterState.Idle -> Button(onClick = {
                if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) search()
                else permission.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
            }, modifier = Modifier.fillMaxWidth().testTag("find-theaters")) { Text("📍 " + t("Find theaters near me")) }
            TheaterState.Locating -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CircularProgressIndicator(Modifier.size(20.dp)); Text(t("Finding theaters near you…"))
            }
            TheaterState.Denied -> Text(t("Allow location in Settings to see theaters near you."), color = MaterialTheme.colorScheme.onSurfaceVariant)
            TheaterState.Failed -> Text(t("Couldn’t find theaters near you right now."), color = MaterialTheme.colorScheme.onSurfaceVariant)
            is TheaterState.Found -> if (s.theaters.isEmpty()) Text(t("No theaters found within 30 km."), color = MaterialTheme.colorScheme.onSurfaceVariant)
                else s.theaters.forEach { TheaterCard(it, movie) }
        }
    }
}

@Composable
private fun TheaterCard(theater: Theater, movie: String) {
    val context = LocalContext.current
    Card(Modifier.fillMaxWidth().testTag("theater-row")) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(theater.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                Text(t("%1\$s km", theater.distanceKm), fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            theater.address?.let { Text(it, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = {
                    openInApp(context, theater.website ?: ("https://www.google.com/search?q=" +
                        URLEncoder.encode("$movie showtimes ${theater.name}", "UTF-8")))
                }) { Text("🎟 " + t("Showtimes"), fontSize = 12.sp) }
                OutlinedButton(onClick = {
                    val label = Uri.encode(theater.name)
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:${theater.lat},${theater.lon}?q=${theater.lat},${theater.lon}($label)"))) }
                }) { Text(t("Directions"), fontSize = 12.sp) }
            }
        }
    }
}

/** A recent or fresh coarse location (no Google Play services needed), or null. */
@SuppressLint("MissingPermission")
private suspend fun currentLocation(context: Context): Location? {
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) return null
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val providers = listOf(LocationManager.NETWORK_PROVIDER, "fused", LocationManager.GPS_PROVIDER, LocationManager.PASSIVE_PROVIDER)
        .filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
    providers.firstNotNullOfOrNull { p -> runCatching { manager.getLastKnownLocation(p) }.getOrNull()?.takeIf { System.currentTimeMillis() - it.time < 30 * 60_000 } }
        ?.let { return it }
    val provider = providers.firstOrNull { it != LocationManager.PASSIVE_PROVIDER } ?: return null
    return withTimeoutOrNull(15_000) {
        suspendCancellableCoroutine<Location?> { cont ->
            val done = androidx.core.util.Consumer<Location?> { location -> if (cont.isActive) cont.resume(location) }
            try {
                LocationManagerCompat.getCurrentLocation(manager, provider, null as androidx.core.os.CancellationSignal?,
                    ContextCompat.getMainExecutor(context), done)
            } catch (e: Exception) {
                if (cont.isActive) cont.resume(null)
            }
        }
    }
}
