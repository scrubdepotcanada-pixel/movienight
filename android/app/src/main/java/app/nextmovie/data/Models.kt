package app.nextmovie.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement

/**
 * The website API mixes snake_case (TMDB fields like poster_path) and camelCase (cookieName, isPremium).
 * Like the iPhone app's convertFromSnakeCase, keys with underscores become camelCase and others stay as they are.
 */
val json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    coerceInputValues = true
}

private fun camel(key: String): String =
    if (!key.contains('_')) key else key.trim('_').split('_').filter { it.isNotEmpty() }
        .mapIndexed { i, part -> if (i == 0) part else part.replaceFirstChar(Char::uppercase) }.joinToString("")

fun camelize(element: JsonElement): JsonElement = when (element) {
    is JsonObject -> JsonObject(element.mapKeys { camel(it.key) }.mapValues { camelize(it.value) })
    is JsonArray -> JsonArray(element.map { camelize(it) })
    else -> element
}

/** Decodes a server response the way the iPhone app does. */
inline fun <reified T> parse(text: String): T = json.decodeFromJsonElement(camelize(json.parseToJsonElement(text)))
inline fun <reified T> parse(element: JsonElement): T = json.decodeFromJsonElement(camelize(element))

enum class MediaKind(val api: String) {
    MOVIE("movie"), SHOW("show");
    val base get() = if (this == SHOW) "/api/shows" else "/api/movies"
    companion object { fun from(value: String?) = if (value == "show") SHOW else MOVIE }
}

@Serializable
data class Provider(val providerId: Int, val providerName: String, val logoPath: String? = null, val providerIds: List<Int>? = null) {
    fun matches(id: Int) = providerId == id || (providerIds ?: emptyList()).contains(id)
    val logoUrl get() = logoPath?.let { "https://image.tmdb.org/t/p/w92$it" }
}

@Serializable
data class WatchProviders(val flatrate: List<Provider>? = null, val rent: List<Provider>? = null, val buy: List<Provider>? = null, val link: String? = null)

@Serializable
data class Movie(
    val id: Int,
    val title: String = "",
    val name: String? = null,
    val posterPath: String? = null,
    val voteAverage: Double? = null,
    val overview: String? = null,
    val releaseDate: String? = null,
    val firstAirDate: String? = null,
    val certification: String? = null,
    val genreIds: List<Int>? = null,
    val reason: String? = null,
    val providers: WatchProviders? = null,
    val recommendationSource: String? = null,
) {
    val displayTitle get() = title.ifBlank { name ?: "" }
    val year get() = (releaseDate ?: firstAirDate)?.takeIf { it.length >= 4 }?.take(4)
    fun posterUrl(width: Int = 342) = posterPath?.let { "https://image.tmdb.org/t/p/w$width$it" }
    fun streams(on: List<Int>) = providers?.flatrate?.any { p -> on.any { p.matches(it) } } == true
}

@Serializable
data class Member(
    val id: Int,
    val name: String,
    val avatar: String? = null,
    val age: Int? = null,
    val maxRating: String? = null,
    val preferredProviders: String? = null,
) {
    val serviceIds: List<Int> get() = runCatching { json.decodeFromString<List<Int>>(preferredProviders ?: "[]") }.getOrDefault(emptyList())
    val effectiveMaxRating: String get() = maxRating?.takeIf { it in RATINGS } ?: defaultRating(age)
    val isWholeFamily get() = id == 0

    companion object {
        val RATINGS = listOf("G", "PG", "PG-13", "R", "NC-17", "ALL")
        /** Same thresholds as the website's defaultMaxRatingForAge and the iPhone app. */
        fun defaultRating(age: Int?): String = when {
            age == null -> "ALL"
            age < 7 -> "G"
            age < 10 -> "PG"
            age < 14 -> "PG-13"
            age < 17 -> "R"
            else -> "ALL"
        }
        /** Shared screen: the strictest cap in the family (G with little kids, else PG). */
        fun wholeFamily(members: List<Member>): Member {
            val cap = if (members.any { it.effectiveMaxRating == "G" || (it.age ?: 18) < 7 }) "G" else "PG"
            val services = members.flatMap { it.serviceIds }.toSortedSet().toList()
            return Member(0, "Whole Family", "🏡", null, cap, services.joinToString(",", "[", "]"))
        }
    }
}

fun ratingLabel(rating: String) = when (rating) {
    "G" -> "G · Little kids"; "PG" -> "PG · Family"; "PG-13" -> "PG-13 · Teens"; "R" -> "R · Adults"; "NC-17" -> "NC-17"; else -> "Everything"
}

@Serializable data class NewMember(val name: String, val avatar: String, val age: Int?, val maxRating: String)

@Serializable data class SavedPick(val id: Int, val title: String, val kind: String, val streamingOn: List<String>? = null)
@Serializable data class Alerts(val enabled: Boolean, val regionName: String? = null)
@Serializable data class SavedPicksResponse(val picks: List<SavedPick> = emptyList(), val isPremium: Boolean = false, val alerts: Alerts? = null)

@Serializable
data class PremiumStatus(
    val canManage: Boolean? = null, val isPremium: Boolean = false, val plan: String? = null,
    val expiresAt: String? = null, val memberCount: Int? = null, val memberLimit: Int? = null,
)

@Serializable data class RecommendationsResponse(val movies: List<Movie> = emptyList(), val region: String? = null)
@Serializable data class GridResponse(val movies: List<Movie> = emptyList())
@Serializable data class GeoResponse(val country: String = "US")

@Serializable data class SessionUser(val id: String, val email: String? = null, val name: String? = null)
/** From /api/mobile/session, /api/mobile/email or /api/mobile/guest. Sent as the website's session cookie. */
@Serializable data class SessionToken(val token: String, val cookieName: String, val expiresAt: String, val user: SessionUser) {
    val isGuest get() = cookieName == "guest_family_id"
}

@Serializable
data class HomeTitle(
    val id: Int, val kind: String = "movie", val title: String = "", val posterPath: String? = null, val backdropPath: String? = null,
    val releaseDate: String? = null, val genreIds: List<Int> = emptyList(), val voteAverage: Double? = null,
    val overview: String? = null, val certification: String? = null,
) {
    val mediaKind get() = MediaKind.from(kind)
    val year get() = releaseDate?.takeIf { it.length >= 4 }?.take(4)
    fun posterUrl(width: Int = 342) = posterPath?.let { "https://image.tmdb.org/t/p/w$width$it" }
    fun backdropUrl() = backdropPath?.let { "https://image.tmdb.org/t/p/w780$it" }
    fun asMovie() = Movie(id = id, title = title, posterPath = posterPath, voteAverage = voteAverage, overview = overview,
        releaseDate = releaseDate, certification = certification, genreIds = genreIds)
}

@Serializable
data class HomeFeed(val tab: String = "", val region: String? = null, val worldwide: Boolean? = null, val showtimes: Boolean? = null,
                    val pick: HomeTitle? = null, val trending: List<HomeTitle> = emptyList())

@Serializable data class Credit(val name: String, val character: String? = null)
@Serializable data class WeeklyEmail(val available: Boolean = false, val enabled: Boolean = false)
@Serializable data class Theater(val name: String, val distanceKm: Double, val lat: Double, val lon: Double, val address: String? = null, val website: String? = null)
@Serializable data class TheatersResponse(val theaters: List<Theater> = emptyList())
@Serializable
data class TitleDetails(
    val originalLanguage: String? = null, val posterPath: String? = null, val releaseDate: String? = null, val certification: String? = null,
    val voteAverage: Double? = null, val overview: String? = null, val runtime: Int? = null, val seasons: Int? = null,
    val genres: List<String>? = null, val genreIds: List<Int>? = null, val director: String? = null, val cast: List<Credit>? = null,
    val trailerKey: String? = null, val networks: List<String>? = null, val status: String? = null, val nextAirDate: String? = null,
    /** Movies playing in theaters now in the viewer's country: Where to watch offers nearby theaters. */
    val inTheaters: Boolean? = null,
) {
    val trailerUrl get() = trailerKey?.takeIf { Regex("^[A-Za-z0-9_-]{11}$").matches(it) }?.let { "https://www.youtube.com/watch?v=$it" }
}

@Serializable data class RewardAccess(val day: String, val unlocked: List<String> = emptyList(), val used: List<String> = emptyList(), val extraCategory: Boolean = false)
@Serializable data class Round(val sessionId: String, val candidates: List<Movie> = emptyList())
@Serializable data class SwipeMatch(val title: String)
@Serializable data class SwipeTally(val perfectMatches: List<SwipeMatch> = emptyList())

data class Genre(val id: Int, val name: String)
val MOVIE_GENRES = listOf(Genre(28, "Action"), Genre(35, "Comedy"), Genre(18, "Drama"), Genre(27, "Horror"), Genre(878, "Sci-Fi"),
    Genre(10749, "Romance"), Genre(53, "Thriller"), Genre(16, "Animation"), Genre(14, "Fantasy"), Genre(99, "Documentary"),
    Genre(9648, "Mystery"), Genre(12, "Adventure"), Genre(10751, "Family"))
val SHOW_GENRES = listOf(Genre(10759, "Action & Adventure"), Genre(35, "Comedy"), Genre(18, "Drama"), Genre(80, "Crime"),
    Genre(10765, "Sci-Fi & Fantasy"), Genre(9648, "Mystery"), Genre(16, "Animation"), Genre(10751, "Family"), Genre(99, "Documentary"), Genre(10764, "Reality"))
fun genresFor(kind: MediaKind) = if (kind == MediaKind.SHOW) SHOW_GENRES else MOVIE_GENRES

data class StreamingService(val id: Int, val name: String)
val STREAMING_SERVICES = listOf(StreamingService(8, "Netflix"), StreamingService(337, "Disney+"), StreamingService(15, "Hulu"),
    StreamingService(1899, "Max"), StreamingService(9, "Prime Video"), StreamingService(386, "Peacock"), StreamingService(531, "Paramount+"),
    StreamingService(350, "Apple TV+"), StreamingService(230, "Crave"))

/** Early picks first, then the AI's matched picks folded in without moving what was seen (same as the iPhone app). */
object EarlyPicks {
    fun merge(early: List<Movie>, final: List<Movie>, seen: Int = 2): List<Movie> {
        val shown = early.map { it.id }.toSet()
        val newAi = final.filter { it.recommendationSource == "ai" && it.id !in shown }.distinctBy { it.id }
        if (newAi.isEmpty()) return early.take(maxOf(final.size, 1))
        val cut = seen.coerceIn(0, early.size)
        val merged = (listOf(newAi.first()) + early.take(cut) + newAi.drop(1) + early.drop(cut)).distinctBy { it.id }.toMutableList()
        val aiIds = newAi.map { it.id }.toSet()
        val target = maxOf(final.size, newAi.size)
        var i = merged.lastIndex
        while (merged.size > target && i >= 0) { if (merged[i].id !in aiIds) merged.removeAt(i); i-- }
        return merged
    }
}

/** Rewarded ads: adult profiles and the shared Whole Family screen, never Premium, kids or teens (same rule as iPhone). */
fun adsEligible(member: Member, premium: PremiumStatus?): Boolean {
    if (premium == null || premium.isPremium) return false
    if (member.isWholeFamily) return true
    if ((member.age ?: 18) < 18) return false
    return member.effectiveMaxRating in listOf("R", "NC-17", "ALL")
}
