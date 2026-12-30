package app.nextmovie.ads

import android.app.Activity
import app.nextmovie.BuildConfig
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Opt-in rewarded ads, like the iPhone app: Google's consent form first (UMP), then one ad.
 * Debug builds use Google's test unit; release builds use the real unit, or offer no ad without one.
 * The shared Whole Family screen is treated as child-directed with G-rated ads only.
 */
object RewardedAds {
    enum class Result { GRANTED, CLOSED, UNAVAILABLE }

    val available get() = BuildConfig.TEST_ADS || Regex("^ca-app-pub-\\d+/\\d+$").matches(BuildConfig.REWARDED_UNIT) &&
        !BuildConfig.REWARDED_UNIT.startsWith("ca-app-pub-3940256099942544/")

    internal suspend fun consent(activity: Activity): Boolean = suspendCancellableCoroutine { cont ->
        val info = UserMessagingPlatform.getConsentInformation(activity)
        info.requestConsentInfoUpdate(activity, ConsentRequestParameters.Builder().build(), {
            UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { if (cont.isActive) cont.resume(info.canRequestAds()) }
        }, { if (cont.isActive) cont.resume(info.canRequestAds()) })
    }

    fun privacyOptionsRequired(activity: Activity) =
        UserMessagingPlatform.getConsentInformation(activity).privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED

    fun showPrivacyOptions(activity: Activity) = UserMessagingPlatform.showPrivacyOptionsForm(activity) { }

    /** Family-safe settings for the shared Whole Family screen, then starts the SDK (once). */
    internal suspend fun configure(activity: Activity, childDirected: Boolean) {
        MobileAds.setRequestConfiguration(RequestConfiguration.Builder().apply {
            if (childDirected) {
                setTagForChildDirectedTreatment(RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_TRUE)
                setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
            }
        }.build())
        suspendCancellableCoroutine { cont -> MobileAds.initialize(activity) { if (cont.isActive) cont.resume(Unit) } }
    }

    suspend fun show(activity: Activity, childDirected: Boolean): Result {
        if (!available || !consent(activity)) return Result.UNAVAILABLE
        configure(activity, childDirected)
        val ad = suspendCancellableCoroutine<RewardedAd?> { cont ->
            RewardedAd.load(activity, BuildConfig.REWARDED_UNIT, AdRequest.Builder().build(), object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) { if (cont.isActive) cont.resume(ad) }
                override fun onAdFailedToLoad(error: LoadAdError) { if (cont.isActive) cont.resume(null) }
            })
        } ?: return Result.UNAVAILABLE
        return suspendCancellableCoroutine { cont ->
            var earned = false
            ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdDismissedFullScreenContent() { if (cont.isActive) cont.resume(if (earned) Result.GRANTED else Result.CLOSED) }
                override fun onAdFailedToShowFullScreenContent(error: AdError) { if (cont.isActive) cont.resume(Result.UNAVAILABLE) }
            }
            ad.show(activity) { earned = true }
        }
    }
}
