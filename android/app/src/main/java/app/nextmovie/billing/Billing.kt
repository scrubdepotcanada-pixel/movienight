package app.nextmovie.billing

import app.nextmovie.i18n.t
import android.app.Activity
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.nextmovie.data.SessionStore
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.android.billingclient.api.queryProductDetails
import com.android.billingclient.api.queryPurchasesAsync
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** Plans sold in the app; product ids match the App Store and the server. */
enum class Plan(val productId: String, val subscription: Boolean, val fallbackLabel: String) {
    MONTHLY("premium_monthly", true, "Monthly · US$4.99/month"),
    YEARLY("premium_yearly", true, "Yearly · US$49.99/year"),
    LIFETIME("premium_lifetime", false, "Lifetime · US$99.99 once"),
}

/**
 * Google Play Billing. Each purchase carries the account's purchase token (obfuscatedAccountId), so the
 * server binds it to the family; the server verifies it with Google, acknowledges it and grants Premium,
 * which the website and the iPhone app share. Restore re-sends everything Google Play says this user owns.
 */
class Billing(context: Context, private val store: SessionStore) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    var products by mutableStateOf<Map<Plan, ProductDetails>>(emptyMap())
        private set
    var message by mutableStateOf<String?>(null)
    var working by mutableStateOf(false)
        private set

    private val client = BillingClient.newBuilder(context)
        .setListener { result, purchases -> if (result.responseCode == BillingClient.BillingResponseCode.OK) scope.launch { deliver(purchases.orEmpty()) } else onFailure(result) }
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .build()

    private suspend fun connect(): Boolean {
        if (client.isReady) return true
        return suspendCancellableCoroutine { cont ->
            client.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(result: BillingResult) { if (cont.isActive) cont.resume(result.responseCode == BillingClient.BillingResponseCode.OK) }
                override fun onBillingServiceDisconnected() { if (cont.isActive) cont.resume(false) }
            })
        }
    }

    suspend fun loadProducts() {
        if (!connect()) { message = t("Google Play isn’t available right now."); return }
        val found = mutableMapOf<Plan, ProductDetails>()
        for ((type, plans) in Plan.entries.groupBy { if (it.subscription) BillingClient.ProductType.SUBS else BillingClient.ProductType.INAPP }) {
            val params = QueryProductDetailsParams.newBuilder().setProductList(plans.map {
                QueryProductDetailsParams.Product.newBuilder().setProductId(it.productId).setProductType(type).build()
            }).build()
            val result = client.queryProductDetails(params)
            result.productDetailsList.orEmpty().forEach { details -> Plan.entries.firstOrNull { it.productId == details.productId }?.let { found[it] = details } }
        }
        products = found
        if (found.isEmpty()) message = t("Premium plans aren’t available on Google Play yet.")
    }

    fun price(plan: Plan): String? = products[plan]?.let { d ->
        d.oneTimePurchaseOfferDetails?.formattedPrice ?: d.subscriptionOfferDetails?.firstOrNull()?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice
    }

    fun buy(activity: Activity, plan: Plan) {
        val details = products[plan] ?: run { message = t("That plan isn’t available yet."); return }
        if (store.session?.isGuest != false) { message = t("Sign in to buy Premium, so it’s saved to your account."); return }
        working = true
        scope.launch {
            val token = runCatching { store.call { it.purchaseToken() } }.getOrElse { working = false; message = it.message; return@launch }
            val product = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).apply {
                details.subscriptionOfferDetails?.firstOrNull()?.offerToken?.let { setOfferToken(it) }
            }.build()
            val params = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(product)).setObfuscatedAccountId(token).build()
            val result = client.launchBillingFlow(activity, params)
            if (result.responseCode != BillingClient.BillingResponseCode.OK) onFailure(result)
        }
    }

    /** Sends every purchase Google Play reports for this user to the server (also used on launch). */
    suspend fun restore(showResult: Boolean = true) {
        if (store.session?.isGuest != false || !connect()) return
        working = true
        val owned = mutableListOf<Purchase>()
        for (type in listOf(BillingClient.ProductType.SUBS, BillingClient.ProductType.INAPP)) {
            owned += client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build()).purchasesList
        }
        deliver(owned)
        if (showResult) message = if (store.isPremium) t("Premium is active.") else if (owned.isEmpty()) t("No purchases found on this Google account.") else message
    }

    private suspend fun deliver(purchases: List<Purchase>) {
        working = true
        for (purchase in purchases) {
            if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) {
                if (purchase.purchaseState == Purchase.PurchaseState.PENDING) message = t("Purchase pending. Premium starts once Google Play confirms it.")
                continue
            }
            for (productId in purchase.products) {
                runCatching { store.call { it.validatePlayPurchase(productId, purchase.purchaseToken) } }
                    .onFailure { message = it.message ?: t("Couldn’t confirm the purchase. Use Restore purchases.") }
            }
            // The server acknowledges after verifying; this is a backstop so Google never refunds a delivered purchase.
            if (!purchase.isAcknowledged && store.call { it.premium() }.isPremium) {
                runCatching { client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build()) { } }
            }
        }
        store.refreshPremium()
        working = false
    }

    private fun onFailure(result: BillingResult) {
        working = false
        message = when (result.responseCode) {
            BillingClient.BillingResponseCode.USER_CANCELED -> null
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> { scope.launch { restore() }; t("You already own this. Restoring…") }
            else -> t("Google Play couldn’t complete the purchase (%1\$s).", result.debugMessage.ifBlank { result.responseCode.toString() })
        }
    }
}
