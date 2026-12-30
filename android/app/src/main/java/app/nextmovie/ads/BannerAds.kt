package app.nextmovie.ads

import android.app.Activity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import app.nextmovie.BuildConfig
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError

/** One AdMob banner among the results, for the same free audiences as rewarded ads (never kids, teens or Premium). */
object BannerAds {
    val available get() = BuildConfig.TEST_ADS || Regex("^ca-app-pub-\\d+/\\d+$").matches(BuildConfig.BANNER_UNIT) &&
        !BuildConfig.BANNER_UNIT.startsWith("ca-app-pub-3940256099942544/")
}

@Composable
fun ResultsBanner(childDirected: Boolean) {
    if (!BannerAds.available) return
    val activity = LocalContext.current as Activity
    var ready by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(childDirected) {
        // Google's privacy message comes first, as for rewarded ads.
        ready = runCatching { RewardedAds.consent(activity).also { if (it) RewardedAds.configure(activity, childDirected) } }.getOrDefault(false)
    }
    if (!ready || failed) return
    BoxWithConstraints(Modifier.fillMaxWidth().padding(vertical = 8.dp).testTag("results-banner"), contentAlignment = Alignment.Center) {
        val width = maxWidth.value.toInt()
        val view = remember(width) {
            AdView(activity).apply {
                setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, width))
                adUnitId = BuildConfig.BANNER_UNIT
                adListener = object : AdListener() { override fun onAdFailedToLoad(error: LoadAdError) { failed = true } }
                loadAd(AdRequest.Builder().build())
            }
        }
        DisposableEffect(view) { onDispose { view.destroy() } }
        Box { AndroidView(factory = { view }) }
    }
}
