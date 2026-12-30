package app.nextmovie

import app.nextmovie.data.EarlyPicks
import app.nextmovie.data.Member
import app.nextmovie.data.Movie
import app.nextmovie.data.PremiumStatus
import app.nextmovie.data.adsEligible
import app.nextmovie.data.parse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EarlyPicksTest {
    private fun m(id: Int, src: String) = Movie(id = id, title = "$id", recommendationSource = src)

    @Test fun aiTopThenAfterSeenCards() {
        val early = (1..20).map { m(it, "related") }
        val final = (100..108).map { m(it, "ai") } + (1..11).map { m(it, "related") }
        val merged = EarlyPicks.merge(early, final)
        assertEquals(20, merged.size)
        assertEquals(100, merged[0].id)
        assertEquals(listOf(1, 2), merged.subList(1, 3).map { it.id })
        assertEquals((101..108).toList(), merged.subList(3, 11).map { it.id })
    }

    @Test fun adRules() {
        val free = PremiumStatus(isPremium = false)
        assertTrue(adsEligible(Member(1, "Adult", age = 30, maxRating = "R"), free))
        assertFalse(adsEligible(Member(2, "Teen", age = 15, maxRating = "R"), free))
        assertFalse(adsEligible(Member(3, "Kid", age = 8), free))
        assertFalse(adsEligible(Member(1, "Adult", age = 30, maxRating = "R"), PremiumStatus(isPremium = true)))
        assertFalse(adsEligible(Member(4, "PG adult", age = 40, maxRating = "PG"), free))
    }

    @Test fun ageDefaultsMatchWebsite() {
        assertEquals(listOf("G", "PG", "PG-13", "R", "ALL", "ALL"), listOf(5, 8, 12, 15, 30, null).map { Member.defaultRating(it) })
    }

    @Test fun decodesServerJson() {
        val movie = parse<Movie>("""{"id":9,"title":"AI 1","poster_path":"/p.jpg","vote_average":7.5,"recommendationSource":"ai","extra":1}""")
        assertEquals("ai", movie.recommendationSource)
        assertEquals("https://image.tmdb.org/t/p/w342/p.jpg", movie.posterUrl())
        val member = parse<Member>("""{"id":3,"name":"Mom","age":40,"max_rating":null,"preferred_providers":"[8,337]"}""")
        assertEquals(listOf(8, 337), member.serviceIds)
        assertEquals("ALL", member.effectiveMaxRating)
        // Mobile session and Premium responses use camelCase.
        val token = parse<app.nextmovie.data.SessionToken>("""{"token":"guest_1","cookieName":"guest_family_id","expiresAt":"2027-03-30T01:40:52.897Z","user":{"id":"guest_1","name":"Guest","email":null}}""")
        assertTrue(token.isGuest)
        assertTrue(parse<PremiumStatus>("""{"isPremium":true,"memberLimit":5}""").isPremium)
    }
}

class DuplicateTest {
    private fun m(id: Int, src: String) = Movie(id = id, title = "$id", recommendationSource = src)

    @Test fun mergeNeverRepeatsATitle() {
        // The same title recommended for two picks, in both early and final lists.
        val early = listOf(m(1, "related"), m(2, "related"), m(1, "related"), m(3, "related"))
        val final = listOf(m(9, "ai"), m(9, "ai"), m(8, "ai"), m(2, "related"))
        val merged = EarlyPicks.merge(early, final)
        assertEquals(merged.map { it.id }.distinct(), merged.map { it.id })
    }
}
