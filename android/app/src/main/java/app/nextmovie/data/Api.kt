package app.nextmovie.data

import android.content.Context
import app.nextmovie.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import kotlinx.serialization.json.JsonElement
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.TimeUnit

class ApiException(val status: Int, message: String) : Exception(message) {
    val unauthorized get() = status == 401
}

/**
 * Talks to the Next Movie website API, like the iPhone app's APIClient. The session token goes in the
 * website's session cookie, so every existing route works unchanged.
 */
class Api(private val context: Context, var session: SessionToken? = null, var language: String? = null, var region: String? = null) {
    private val base = BuildConfig.API_BASE
    private val http = OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(120, TimeUnit.SECONDS).build()
    private val jsonType = "application/json".toMediaType()

    private fun request(method: String, path: String, query: Map<String, String?> = emptyMap(), body: JsonElement? = null,
                        authenticated: Boolean = true, accept: String = "application/json"): Request {
        val url = (base + path).toHttpUrl().newBuilder().apply { query.forEach { (k, v) -> if (v != null) addQueryParameter(k, v) } }.build()
        val cookies = buildList {
            val s = session
            if (authenticated && s != null) add("${s.cookieName}=${s.token}")
            language?.let { add("locale=$it") }
            region?.takeIf { it == "US" || it == "CA" }?.let { add("nextmovie_region=$it") }
        }
        return Request.Builder().url(url).header("Accept", accept).apply {
            if (cookies.isNotEmpty()) header("Cookie", cookies.joinToString("; "))
            method(method, body?.toString()?.toRequestBody(jsonType) ?: if (method == "GET") null else "{}".toRequestBody(jsonType))
        }.build()
    }

    private suspend fun call(req: Request): String = withContext(Dispatchers.IO) {
        http.newCall(req).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) throw error(response.code, text)
            text
        }
    }

    private fun error(status: Int, text: String): ApiException {
        val body = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
        val message = body?.get("error")?.jsonPrimitive?.content ?: body?.get("message")?.jsonPrimitive?.content
        return ApiException(status, if (status == 401) "Please sign in again." else message ?: "Something went wrong ($status).")
    }

    private suspend inline fun <reified T> get(path: String, query: Map<String, String?> = emptyMap(), authenticated: Boolean = true): T =
        parse(call(request("GET", path, query, authenticated = authenticated)))

    private suspend inline fun <reified T> send(method: String, path: String, body: JsonElement?, authenticated: Boolean = true): T =
        parse(call(request(method, path, body = body, authenticated = authenticated)))

    private suspend fun sendIgnoring(method: String, path: String, body: JsonElement?) { call(request(method, path, body = body)) }

    // ── Sign-in ──
    suspend fun exchangeGoogle(idToken: String): SessionToken =
        send("POST", "/api/mobile/session", buildJsonObject { put("provider", "google"); put("identityToken", idToken) }, authenticated = false)
    suspend fun sendEmailCode(email: String) { call(request("POST", "/api/mobile/email", body = buildJsonObject { put("email", email) }, authenticated = false)) }
    suspend fun verifyEmailCode(email: String, code: String): SessionToken =
        send("POST", "/api/mobile/email", buildJsonObject { put("email", email); put("code", code) }, authenticated = false)
    suspend fun guestSession(): SessionToken = send("POST", "/api/mobile/guest", null, authenticated = false)

    // ── Profiles ──
    suspend fun members(): List<Member> = get("/api/members")
    suspend fun addMember(member: NewMember): Member = send("POST", "/api/members", json.encodeToJsonElement(NewMember.serializer(), member))
    suspend fun deleteMember(id: Int) = sendIgnoring("DELETE", "/api/members", buildJsonObject { put("memberId", id) })
    suspend fun updateServices(memberId: Int, ids: List<Int>) =
        sendIgnoring("PATCH", "/api/members", buildJsonObject { put("memberId", memberId); putJsonArray("preferredProviders") { ids.forEach { add(it) } } })

    // ── Catalog ──
    suspend fun country(): String = get<GeoResponse>("/api/geo", authenticated = false).country
    suspend fun home(tab: String, maxRating: String?, seed: Pair<Int, MediaKind>? = null): HomeFeed = get("/api/home", mapOf(
        "tab" to tab, "lang" to (language ?: "en"), "region" to region, "maxRating" to maxRating,
        "seed" to seed?.let { "${it.second.api}:${it.first}" }))
    suspend fun popularGrid(kind: MediaKind, page: Int, maxRating: String?, genre: Int?): List<Movie> =
        get<GridResponse>(kind.base + "/popular-grid", mapOf("page" to page.toString(), "genre" to genre?.toString(),
            "maxRating" to maxRating?.takeIf { it != "ALL" })).movies
    suspend fun search(query: String, kind: MediaKind): List<Movie> {
        val q = query.trim().take(100)
        if (q.isEmpty()) return emptyList()
        return parse(call(request("GET", kind.base + "/search", mapOf("q" to q))))
    }
    suspend fun whereToWatch(id: Int, kind: MediaKind): WatchProviders =
        get(kind.base + "/providers", mapOf((if (kind == MediaKind.SHOW) "showId" else "movieId") to id.toString()))
    /** Movie theaters up to 30 km away, closest first. */
    suspend fun theaters(lat: Double, lon: Double): TheatersResponse =
        get("/api/theaters", mapOf("lat" to "%.4f".format(java.util.Locale.US, lat), "lon" to "%.4f".format(java.util.Locale.US, lon)), authenticated = false)
    suspend fun details(id: Int, kind: MediaKind): TitleDetails =
        get(kind.base + "/details", mapOf((if (kind == MediaKind.SHOW) "showId" else "movieId") to id.toString()))

    // ── Picks ──
    /**
     * Picks seeded by 3+ favorites. With [onEarly], the server streams checked early picks first
     * (shown while the AI picks are coming), then the full result.
     */
    suspend fun recommendations(kind: MediaKind, favorites: List<Movie>, memberId: Int?, genre: Genre?, serviceIds: List<Int>,
                                familyCap: String?, excludeIds: List<Int> = emptyList(), refreshOnly: Boolean = false,
                                shownIds: List<Int> = emptyList(), onEarly: (suspend (List<Movie>) -> Unit)? = null): RecommendationsResponse {
        val body = buildJsonObject {
            familyCap?.let { put("guestMaxRating", it) }
            putJsonArray("excludeIds") { excludeIds.forEach { add(it) } }
            put("category", genre?.id?.toString() ?: "for-you")
            put("refreshOnly", refreshOnly)
            putJsonArray("shownIds") { shownIds.forEach { add(it) } }
            putJsonArray("moviePicks") { favorites.forEach { m -> add(buildJsonObject { put("title", m.displayTitle); if (m.id > 0) put("tmdbId", m.id) }) } }
            memberId?.let { put("memberId", it) }
            genre?.let { put("genreName", it.name) }
            if (serviceIds.isNotEmpty()) putJsonArray("preferredProviderIds") { serviceIds.forEach { add(it) } }
        }
        val path = kind.base + "/for-you"
        if (onEarly == null) return parse(call(request("POST", path, body = body)))
        return withContext(Dispatchers.IO) {
            http.newCall(request("POST", path, body = body, accept = "application/x-ndjson")).execute().use { response ->
                if (!response.isSuccessful) throw error(response.code, response.body?.string().orEmpty())
                val source = response.body ?: throw ApiException(500, "Something went wrong. Please try again.")
                if (response.header("Content-Type")?.contains("x-ndjson") != true) return@use parse<RecommendationsResponse>(source.string())
                val reader = source.charStream().buffered()
                while (true) {
                    val line = reader.readLine() ?: break
                    if (line.isBlank()) continue
                    val event = runCatching { json.parseToJsonElement(line).jsonObject }.getOrNull() ?: continue
                    when (event["type"]?.jsonPrimitive?.content) {
                        "partial" -> {
                            val early = event["data"]?.let { parse<RecommendationsResponse>(it) }?.movies.orEmpty()
                            if (early.isNotEmpty()) withContext(Dispatchers.Main) { onEarly(early) }
                        }
                        "result" -> return@use parse<RecommendationsResponse>(event["data"]!!)
                        "error" -> throw ApiException(event["status"]?.jsonPrimitive?.intOrNull ?: 500, "Couldn’t get picks. Please try again.")
                    }
                }
                throw ApiException(500, "Couldn’t get picks. Please try again.")
            }
        }
    }

    suspend fun moodPicks(mood: String, kind: MediaKind, memberId: Int?, familyCap: String?): RecommendationsResponse =
        send("POST", "/api/movies/mood", buildJsonObject {
            put("mood", mood); put("contentType", kind.api); memberId?.let { put("memberId", it) }; familyCap?.let { put("guestMaxRating", it) }
            putJsonArray("excludeIds") {}
        })

    suspend fun rate(movie: Movie, liked: Boolean, memberId: Int, kind: MediaKind, category: String) =
        sendIgnoring("POST", if (liked) "/api/movies/watched" else "/api/movies/dislike", buildJsonObject {
            put("memberId", memberId); put("contentType", kind.api); put("category", category)
            put("movie", buildJsonObject { put("id", movie.id); put("title", movie.displayTitle); put("poster_path", movie.posterPath)
                put("vote_average", movie.voteAverage); put("certification", movie.certification) })
        })

    // ── Saved ──
    private val guestPrefs get() = context.getSharedPreferences("guest-saves", Context.MODE_PRIVATE)
    private val guestKey get() = session?.takeIf { it.isGuest }?.let { "guest-saves-" + it.user.id }
    private fun guestPicks(key: String): List<SavedPick> =
        runCatching { json.decodeFromString(ListSerializer(SavedPick.serializer()), guestPrefs.getString(key, "[]")!!) }.getOrDefault(emptyList())

    suspend fun savedPicks(): SavedPicksResponse = guestKey?.let { SavedPicksResponse(guestPicks(it), false) } ?: get("/api/saved-picks")
    suspend fun save(pick: SavedPick) {
        guestKey?.let { key ->
            val list = listOf(pick) + guestPicks(key).filterNot { it.id == pick.id && it.kind == pick.kind }
            guestPrefs.edit().putString(key, json.encodeToString(ListSerializer(SavedPick.serializer()), list)).apply(); return
        }
        sendIgnoring("POST", "/api/saved-picks", buildJsonObject { put("id", pick.id); put("title", pick.title); put("kind", pick.kind) })
    }
    suspend fun removeSaved(pick: SavedPick) {
        guestKey?.let { key ->
            val list = guestPicks(key).filterNot { it.id == pick.id && it.kind == pick.kind }
            guestPrefs.edit().putString(key, json.encodeToString(ListSerializer(SavedPick.serializer()), list)).apply(); return
        }
        sendIgnoring("DELETE", "/api/saved-picks", buildJsonObject { put("id", pick.id); put("kind", pick.kind) })
    }
    /** The weekly movie email (opt-in). Not available for guests, who have no email address. */
    suspend fun weeklyEmail(): WeeklyEmail = get("/api/newsletter/preference")
    suspend fun setWeeklyEmail(enabled: Boolean) = sendIgnoring("PUT", "/api/newsletter/preference", buildJsonObject { put("enabled", enabled) })
    suspend fun setAlerts(enabled: Boolean) = sendIgnoring("PUT", "/api/saved-picks/alerts", buildJsonObject { put("enabled", enabled) })

    // ── Premium and rewards ──
    suspend fun premium(): PremiumStatus = get("/api/premium")
    suspend fun purchaseToken(): String = get<JsonObject>("/api/mobile/purchases")["token"]!!.jsonPrimitive.content
    suspend fun validatePlayPurchase(productId: String, purchaseToken: String) = sendIgnoring("POST", "/api/mobile/purchases", buildJsonObject {
        put("platform", "android"); put("productId", productId); put("purchaseToken", purchaseToken)
    })
    suspend fun rewards(member: Int, sessionId: UUID, earned: String? = null, day: String = LocalDate.now().toString()): RewardAccess =
        if (earned != null) send("POST", "/api/mobile/rewards", buildJsonObject {
            put("memberId", member); put("sessionId", sessionId.toString()); put("feature", earned); put("day", day)
            put("mode", if (BuildConfig.TEST_ADS) "test" else "live")
        }) else get("/api/mobile/rewards", mapOf("memberId" to member.toString(), "sessionId" to sessionId.toString(), "day" to day))

    // ── Family Swipe ──
    suspend fun startRound(memberIds: List<Int>): Round = send("POST", "/api/swipe/create", buildJsonObject { putJsonArray("memberIds") { memberIds.forEach { add(it) } } })
    suspend fun vote(sessionId: String, member: Int, movie: Int, yes: Boolean) = sendIgnoring("POST", "/api/swipe/vote", buildJsonObject {
        put("sessionId", sessionId); put("memberId", member); put("tmdbId", movie); put("vote", if (yes) "yes" else "no")
    })
    suspend fun matches(sessionId: String): List<String> = get<SwipeTally>("/api/swipe/results", mapOf("sessionId" to sessionId)).perfectMatches.map { it.title }

    // ── Account ──
    suspend fun deleteAccount() = sendIgnoring("DELETE", "/api/account", buildJsonObject { put("confirm", "DELETE") })
}
