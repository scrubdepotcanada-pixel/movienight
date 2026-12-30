"use client";

import DataAttribution from "@/components/DataAttribution";
import { devicePicks, pickKey, updateDevicePick } from "@/lib/device-picks";
import { useCardSummaries } from "@/components/useCardSummaries";
import { useWatchRegion } from "@/components/WatchRegionProvider";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { LockedExtraPicks, REFINEMENTS, ResultsPremiumCard, ResultsUpgradeSheet, type ResultsOffer } from "@/components/ResultsPremium";
import { getUpgradePlacement, trackResults, UPGRADE_PLACEMENT_KEY, type SavedPick } from "@/lib/results-funnel";
import { movieLanguageName } from "@/lib/movie-languages";
import PremiumModal from "@/components/PremiumModal";
import AppTabBar from "@/components/AppTabBar";
import HomeDiscover from "@/components/HomeDiscover";
import RewardedOffer from "@/components/RewardedOffer";
import AdSlot from "@/components/AdSlot";
import { ADSENSE_RESULTS_SLOT, REWARDED_ADS_ENABLED, adsAllowedFor, localDay, trackReward } from "@/lib/web-ads";
import MemberSelector from "@/components/MemberSelector";
import InlineFilters, { PersonSearch } from "@/components/InlineFilters";
import { allowedCertifications, defaultMaxRatingForAge, isMovieAllowed, type MaxRating } from "@/lib/ageRating";
import { dedupeProviderLabels as dedupeProviders, matchesProvider } from "@/lib/provider-label";
import { WATCH_REGIONS, type WatchRegion } from "@/lib/watch-region";
import CountrySwitch from "@/components/CountrySwitch";
import { LanguageMenu } from "@/components/LanguageSwitch";
import { providersForRegion } from "@/lib/providers";
import { RECOMMENDATION_STEPS, RECOMMENDATION_STREAM_TYPE, readRecommendationProgress, type RecommendationStage, type SeededMovieContext } from "@/lib/recommendation-progress";
import { googleSignIn } from "@/lib/google-sign-in";

interface WatchProvider {
  provider_id: number;
  provider_ids?: number[];
  provider_name: string;
  logo_path: string;
}

interface Movie {
  id: number;
  title: string;
  poster_path: string | null;
  vote_average: number;
  credit?: string;
  overview?: string;
  release_date?: string;
  runtime?: number;
  wideOnly?: boolean;
  certification?: string;
  genre_ids?: number[];
  reason?: string;
  original_language?: string;
  original_title?: string;
  spoken_languages?: { iso_639_1: string }[];
  recommendationSource?: "ai" | "related" | "catalog";
  providers?: {
    flatrate?: WatchProvider[];
    rent?: WatchProvider[];
    buy?: WatchProvider[];
    link?: string;
  };
}

interface SavedSession {
  category: string;
  content_type: "movie" | "show";
  count: number;
  updated_at?: string;
}

interface Member {
  id: number;
  name: string;
  avatar: string;
  age?: number | null;
  max_rating?: string | null;
  preferred_providers?: string | null;
}

const TMDB_IMG = "https://image.tmdb.org/t/p";
const MIN_PICK_COUNT = 3;
const MAX_PICK_COUNT = 5;

const PICKER_PREMIUM_FEATURES = [
  { id: "person", label: "Actor/Director", description: "Search for an actor or director and browse movies they worked on." },
  { id: "language", label: "Language", description: "Find movies in their original language, such as Spanish, French, or Korean." },
  { id: "runtime", label: "Runtime", description: "Set a maximum runtime to find movies that fit the time you have tonight." },
  { id: "rating", label: "8+ rating", description: "Find movies with an audience score of 8 out of 10 or higher." },
] as const;
type PickerPremiumFeature = typeof PICKER_PREMIUM_FEATURES[number];
const PREFERRED_PROVIDERS_KEY = "nextmovie_preferred_providers_v1";

// TMDB watch-provider IDs — stable across regions. Lets a user say "I have
// these" once so results rank what's actually watchable tonight first.

function sortForDisplay(movies: Movie[], preferredProviderIds: number[]): Movie[] {
  const ranked = movies.some((movie) => movie.recommendationSource) ? movies : sortByRating(movies);
  if (preferredProviderIds.length === 0) return ranked;
  const isWatchableNow = (movie: Movie) => (movie.providers?.flatrate || [])
    .some((provider) => preferredProviderIds.some((id) => matchesProvider(provider, id)));
  return [...ranked].sort((a, b) => {
    const catalogOrder = Number(a.recommendationSource === "catalog") - Number(b.recommendationSource === "catalog");
    return catalogOrder || Number(isWatchableNow(b)) - Number(isWatchableNow(a));
  });
}

const GENRE_MAP: Record<string, string> = {
  "28": "Action", "35": "Comedy", "18": "Drama", "27": "Horror",
  "878": "Sci-Fi", "10749": "Romance", "53": "Thriller", "16": "Animation",
  "14": "Fantasy", "99": "Documentary", "9648": "Mystery", "12": "Adventure", "10751": "Family",
};

const TV_GENRE_MAP: Record<string, string> = {
  "10759": "Action & Adventure", "35": "Comedy", "18": "Drama", "80": "Crime",
  "10765": "Sci-Fi & Fantasy", "9648": "Mystery", "16": "Animation",
  "10751": "Family", "99": "Documentary", "10764": "Reality",
};

function genreMapFor(contentType: "movie" | "show"): Record<string, string> {
  return contentType === "show" ? TV_GENRE_MAP : GENRE_MAP;
}

function genreLabel(category: string, contentType: "movie" | "show" = "movie"): string {
  if (category === "for-you" || category === "all") return "All Genres";
  return genreMapFor(contentType)[category] || category;
}

function posterUrl(path: string | null, size = "w342") {
  if (!path) return "";
  return `${TMDB_IMG}/${size}${path}`;
}

const DECADE_FILTERS: { value: string; label: string }[] = [
  { value: "2020", label: "2020s+" },
  { value: "2010", label: "2010s+" },
  { value: "2000", label: "2000s+" },
  { value: "1990", label: "1990s+" },
];

function passesDecade(movie: Movie, minDecade: string | null): boolean {
  if (!minDecade) return true;
  const year = movie.release_date ? parseInt(movie.release_date.slice(0, 4)) : 0;
  return year >= Number(minDecade);
}

function sortByRating(movies: Movie[]): Movie[] {
  return [...movies].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
}

function consumePendingProvider(): number | undefined {
  try {
    const value = Number(sessionStorage.getItem("nextmovie_pending_provider"));
    sessionStorage.removeItem("nextmovie_pending_provider");
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

const PENDING_GENRE_KEY = "nextmovie_pending_genre";

function consumePendingGenre(): { genreId: string; type: "movie" | "show" } | null {
  try {
    const raw = sessionStorage.getItem(PENDING_GENRE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_GENRE_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed?.genreId || !/^\d+$/.test(parsed.genreId)) return null;
    return { genreId: parsed.genreId, type: parsed.type === "show" ? "show" : "movie" };
  } catch {
    return null;
  }
}

const PENDING_MOOD_KEY = "nextmovie_pending_mood";

function consumePendingMood(): { mood: string; type: "movie" | "show" } | null {
  try {
    const raw = sessionStorage.getItem(PENDING_MOOD_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_MOOD_KEY);
    const parsed = JSON.parse(raw);
    if (!parsed?.mood || typeof parsed.mood !== "string") return null;
    return { mood: parsed.mood, type: parsed.type === "show" ? "show" : "movie" };
  } catch {
    return null;
  }
}

// NextAuth's pages.error is set to "/" (no dedicated error page), so a
// failed sign-in redirects back here with ?error=<code>. These map that
// code to something a user — and whoever's debugging it — can act on.
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  Configuration: "Sign-in is misconfigured on our end — we've been notified. Try again shortly, or continue as a guest for now.",
  AccessDenied: "Google didn't grant access — you may have cancelled the sign-in, or this app isn't yet approved for your account. Try again, or continue as a guest.",
  OAuthSignin: "Couldn't start the Google sign-in — please try again.",
  OAuthCallback: "Google sign-in didn't complete — please try again. If this keeps happening, it's likely a configuration issue on our end.",
  OAuthCreateAccount: "Couldn't create your account from Google sign-in — please try again.",
  Callback: "Something went wrong finishing sign-in — please try again.",
  OAuthAccountNotLinked: "That email is already linked to a different sign-in method. Try the method you used originally.",
  SessionRequired: "Please sign in to continue.",
  Default: "Sign-in didn't go through — please try again, or continue as a guest for now.",
};

const FREE_CATEGORY_LIMIT = 2;
const PROFILE_LIMIT_MESSAGE = "Free accounts include 2 family profiles. Premium adds unlimited profiles, each with its own age limit and picks.";

export default function ClientPage() {
  const { data: session, status } = useSession();

  const [members, setMembers] = useState<Member[]>([]);
  const [profileState, setProfileState] = useState<"loading" | "ready" | "error">("loading");
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [everyone, setEveryone] = useState(false);
  const recommendationRequest = useRef<{ controller: AbortController; back: "pick" | "saved-genres" } | null>(null);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const isLoggedIn = status === "authenticated" || guestMode;

  const [step, setStep] = useState<"select-member" | "saved-genres" | "pick" | "loading" | "results">("select-member");
  // Results opened with early picks while the AI picks (matched to this person) are still coming.
  const [aiPending, setAiPending] = useState(false);
  const earlyShown = useRef(false);
  // Like the app: the picker page has a Home view (what's on) and a Pick view (Pick 3).
  const [pickView, setPickView] = useState<"home" | "pick">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "pick" ? "pick" : "home");
  const showPickView = () => { setPickView("pick"); window.scrollTo({ top: 0 }); };
  const showHomeView = () => { setPickView("home"); window.scrollTo({ top: 0 }); };
  const { country: countryOverride } = useWatchRegion();
  const activeCountry = useRef<WatchRegion>(countryOverride);
  const [contentType, setContentType] = useState<"movie" | "show">("movie");
  const apiBase = contentType === "show" ? "/api/shows" : "/api/movies";
  const [guestMaxRating, setGuestMaxRating] = useState<string | null>("PG"); // safe default until the guest actively confirms
  const [guestRatingTouched, setGuestRatingTouched] = useState(false);
  // Purely a UI toggle (never affects the results-gate logic, which only
  // ever checks guestRatingTouched) — once a guest has confirmed a tier,
  // collapse the 4-button picker to a one-line summary so it isn't eating
  // ~140px of above-the-fold space on every return visit.
  const [guestRatingExpanded, setGuestRatingExpanded] = useState(false);
  const findMoviesAudienceDialog = useRef<HTMLDialogElement>(null);
  const [preferredProviders, setPreferredProviders] = useState<number[]>([]);
  const [showProvidersPanel, setShowProvidersPanel] = useState(false);
  const [discoverFilters, setDiscoverFilters] = useState<{
    providerId?: number; providerName?: string; region?: string;
    language?: string; languageName?: string; originCountry?: "IR";
    minRating?: number; maxRuntime?: number;
  }>({});
  const [pickerOffer, setPickerOffer] = useState<PickerPremiumFeature | null>(null);
  const [pickerTool, setPickerTool] = useState<PickerPremiumFeature | null>(null);
  const pickerToolDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = pickerToolDialog.current;
    if (pickerTool && dialog && !dialog.open) dialog.showModal();
  }, [pickerTool]);

  // Today's rewarded unlocks; reloaded when the page returns after local midnight.
  useEffect(() => {
    let loadedDay = "";
    const refresh = () => {
      const day = localDay();
      if (day === loadedDay) return;
      loadedDay = day;
      setDailyUnlocked(new Set());
      fetch(`/api/rewards?day=${day}`)
        .then((response) => response.ok ? response.json() : null)
        .then((data) => { if (loadedDay === day && Array.isArray(data?.unlocked)) setDailyUnlocked(new Set(data.unlocked)); })
        .catch(() => {});
    };
    refresh();
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  const [gridMovies, setGridMovies] = useState<Movie[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  // Picks for the OTHER content type, stashed on toggle so switching
  // Movies <-> Shows restores each type's picks instead of wiping them.
  const [picksStash, setPicksStash] = useState<Record<"movie" | "show", Array<{ movie: Movie }>>>({ movie: [], show: [] });
  const [recommendations, setRecommendations] = useState<Movie[]>([]);
  const [recBuffer, setRecBuffer] = useState<Movie[]>([]);
  const [lastSwipe, setLastSwipe] = useState<{ movie: Movie; direction: "left" | "right"; replacement: Movie | null } | null>(null);
  const [loadingGrid, setLoadingGrid] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [gridPage, setGridPage] = useState(1);
  const [showMoreCount, setShowMoreCount] = useState(0);
  // True once a "Show More" fetch has come back with nothing new for the
  // current genre/type — the real signal, not a fixed decrementing count.
  const [gridExhausted, setGridExhausted] = useState(false);
  const [activeGenre, setActiveGenre] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("for-you");
  const [archiveError, setArchiveError] = useState("");
  const [archivedSession, setArchivedSession] = useState<SavedSession | null>(null);
  const [archivePending, setArchivePending] = useState(false);
  const [savedCategories, setSavedCategories] = useState<SavedSession[]>([]);
  const [categoryLimitOpen, setCategoryLimitOpen] = useState(false);
  const [sessionOfferOpen, setSessionOfferOpen] = useState(false);
  // Features a free visitor unlocked today (local date) by watching a rewarded ad.
  const [dailyUnlocked, setDailyUnlocked] = useState<Set<string>>(() => new Set());
  const [recommendationStage, setRecommendationStage] = useState<RecommendationStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swipingId, setSwipingId] = useState<number | null>(null);
  const [fetchingMore, setFetchingMore] = useState(false);
  const [likedStreak, setLikedStreak] = useState<string[]>([]);
  const [refining, setRefining] = useState(false);
  const [minDecade, setMinDecade] = useState<string | null>(null);
  // Which decade value we've already confirmed has nothing left to fetch —
  // cleared whenever the era changes or a fresh results set starts.
  const [eraExhausted, setEraExhausted] = useState<string | null>(null);
  const seedTitlesRef = useRef<string[]>([]);
  const shownIdsRef = useRef<Set<number>>(new Set());
  const guestLikedTitlesRef = useRef<string[]>([]);
  // Guests have no DB — without this, a Nope/Less-like-this/Already-watched
  // only removed a title from the CURRENT list; nothing stopped it from
  // reappearing on the next search (or even a "find more" in the same
  // search), since every exclusion elsewhere in this file is DB-backed and
  // only applies to signed-in members. Persists for the whole guest
  // session (not reset by a new search or "Pick Again" — only genuinely
  // disliked/seen titles belong here, not just previously-shown ones).
  const guestExcludedIdsRef = useRef<Set<number>>(new Set());
  const guestExcludedTitlesRef = useRef<string[]>([]);
  const hasRestoredGuestRef = useRef(false);

  // Every movie/show object the user has seen this pick session (browse grid,
  // search results, a person's filmography) — handleGetRecommendations reads
  // from this instead of just gridMovies, so a selection made while searching
  // still resolves correctly after switching back to Browse.
  const seenMoviesRef = useRef<Map<number, Movie>>(new Map());
  const rememberMovies = (movies: Movie[]) => {
    for (const m of movies) seenMoviesRef.current.set(m.id, m);
  };

  // ── Search, people, and mood ──
  const [isPremium, setIsPremium] = useState(false);
  const [billingIdentity, setBillingIdentity] = useState<string | null>(null);
  const [extraPickCount, setExtraPickCount] = useState(0);
  const [seededContext, setSeededContext] = useState<SeededMovieContext | null>(null);
  const resettingGuest = useRef(false);
  const [resultsOffer, setResultsOffer] = useState<ResultsOffer | null>(null);
  const [toast,setToast] = useState("");
  const [onlyMine,setOnlyMine] = useState(true);
  const [hasLast,setHasLast] = useState(false);
  const [previews,setPreviews] = useState<{poster:string}[]>([]);
  const summary = useCardSummaries(step === "results" ? recommendations.map(m=>({id:m.id,title:m.title,kind:contentType})) : [], countryOverride);
  useEffect(()=>{
    if (!toast) return;
    const timer=setTimeout(()=>setToast(""),3000);
    return ()=>clearTimeout(timer);
  },[toast]);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  // Titles of saved picks (newest first), so Home can say what its first tab is based on.
  const [savedTitles, setSavedTitles] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try { return Object.fromEntries(devicePicks().map((pick) => [pickKey(pick), pick.title])); } catch { return {}; }
  });
  const [saveError, setSaveError] = useState("");
  const [memberLimit, setMemberLimit] = useState<number | null>(null);
  const [profileActionError, setProfileActionError] = useState("");
  const [searchMode, setSearchMode] = useState<"browse" | "search" | "person">("browse");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Movie[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [personResults, setPersonResults] = useState<{ id: number; name: string; known_for_department: string; profile_path: string | null }[]>([]);
  const [activePerson, setActivePerson] = useState<{ id: number; name: string } | null>(null);
  const [personMovies, setPersonMovies] = useState<Movie[]>([]);
  const [personLoading, setPersonLoading] = useState(false);
  const [showMoodPanel, setShowMoodPanel] = useState(false);
  const [moodText, setMoodText] = useState("");
  const [moodLoading, setMoodLoading] = useState(false);
  const [activeMood, setActiveMood] = useState<string | null>(null);
  const [upsellFeature, setUpsellFeature] = useState<string | null>(null);

  // Guests have no DB-backed session — persist to localStorage so a refresh
  // or accidental tab close doesn't wipe out picks/results. Signed-in users
  // already get this for free via /api/session.
  const GUEST_STORAGE_KEY = "nextmovie_guest_session_v1";
  const LAST_RESULTS = "nextmovie_guest_last_results";
  const GUEST_STORAGE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

  function clearGuestStorage() {
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
      localStorage.removeItem(LAST_RESULTS);
      localStorage.removeItem(PREFERRED_PROVIDERS_KEY);
      sessionStorage.removeItem(PENDING_GENRE_KEY);
      sessionStorage.removeItem(PENDING_MOOD_KEY);
      sessionStorage.removeItem("nextmovie_pending_provider");
      sessionStorage.removeItem("nextmovie_pending_movie");
    } catch {}
  }

  function resetGuest() {
    resettingGuest.current = true;
    recommendationRequest.current?.controller.abort();
    clearGuestStorage();
    window.location.replace("/?fresh=1&guest=1");
  }

  function readGuestSnapshot(key=GUEST_STORAGE_KEY): Record<string, unknown> | null {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!snap || Date.now() - (snap.savedAt || 0) > GUEST_STORAGE_MAX_AGE_MS) {
        localStorage.removeItem(key);
        return null;
      }
      if (snap.step !== "pick" && snap.step !== "results") return null;
      return snap;
    } catch {
      return null;
    }
  }

  // Keep the first server and browser render identical, then check storage
  // before allowing a new guest session to replace a returning guest.
  const [hasPendingGuestRestore, setPendingRestore] = useState(false);
  useEffect(()=>{
    if (hasRestoredGuestRef.current || !readGuestSnapshot()) return;
    setPendingRestore(true);
    const timer=setTimeout(()=>setPendingRestore(false),2500);
    return ()=>clearTimeout(timer);
  },[]);

  useEffect(() => {
    if (hasRestoredGuestRef.current) return;
    if (status === "loading" || status === "authenticated") return;
    hasRestoredGuestRef.current = true;
    setPendingRestore(false);
    const context = new URLSearchParams(window.location.search);
    if (context.has("fresh")) {
      clearGuestStorage();
      window.history.replaceState(window.history.state, "", window.location.pathname);
      if (context.get("guest") === "1") handleGuestStart();
      return;
    }
    const last = readGuestSnapshot(LAST_RESULTS);
    setHasLast(Boolean(last));
    const snap = context.has("resume") ? last ?? readGuestSnapshot() : readGuestSnapshot() ?? last;
    if (context.has("resume")) window.history.replaceState(window.history.state,"","/");
    if (!snap) return;
    if (["genre", "provider", "mood", "movie"].some((key) => context.has(key))) {
      setGuestMaxRating((snap.guestMaxRating as string) ?? "PG");
      setGuestRatingTouched(Boolean(snap.guestRatingTouched));
      return;
    }
    setGuestMode(true);
    setDiscoverFilters((snap.discoverFilters as typeof discoverFilters) || {});
    setActiveMood((snap.activeMood as string) || null);
    setGuestMaxRating((snap.guestMaxRating as string) ?? "PG");
    setGuestRatingTouched(Boolean(snap.guestRatingTouched));
    setContentType(snap.contentType === "show" ? "show" : "movie");
    setActiveGenre((snap.activeGenre as string) ?? null);
    setActiveCategory((snap.activeCategory as string) || "for-you");
    setMinDecade((snap.minDecade as string) ?? null);
    setSelectedIds(new Set(Array.isArray(snap.selectedIds) ? (snap.selectedIds as number[]).slice(0, MAX_PICK_COUNT) : []));
    const restoredGrid = Array.isArray(snap.gridMovies) ? (snap.gridMovies as Movie[]) : [];
    const restoredRecs = Array.isArray(snap.recommendations) ? (snap.recommendations as Movie[]) : [];
    const restoredBuffer = Array.isArray(snap.recBuffer) ? (snap.recBuffer as Movie[]) : [];
    setGridMovies(restoredGrid);
    setRecommendations(restoredRecs);
    setRecBuffer(restoredBuffer);
    // Every title the restored state references must also exist in
    // seenMoviesRef, or resolving picks later (handleGetRecommendations,
    // toggling content type) would silently drop them.
    rememberMovies([...restoredGrid, ...restoredRecs, ...restoredBuffer]);
    const restoredStash = (snap.picksStash as Record<"movie" | "show", Array<{ movie: Movie }>>) || { movie: [], show: [] };
    setPicksStash(restoredStash);
    rememberMovies([...(restoredStash.movie || []), ...(restoredStash.show || [])].map((p) => p.movie));
    setExtraPickCount(typeof snap.extraPickCount === "number" ? snap.extraPickCount : 0);
    setSeededContext((snap.seededContext as SeededMovieContext) ?? null);
    seedTitlesRef.current = Array.isArray(snap.seedTitles) ? (snap.seedTitles as string[]) : [];
    shownIdsRef.current = new Set(Array.isArray(snap.shownIds) ? (snap.shownIds as number[]) : []);
    guestLikedTitlesRef.current = Array.isArray(snap.guestLikedTitles) ? (snap.guestLikedTitles as string[]) : [];
    guestExcludedIdsRef.current = new Set(Array.isArray(snap.guestExcludedIds) ? (snap.guestExcludedIds as number[]) : []);
    guestExcludedTitlesRef.current = Array.isArray(snap.guestExcludedTitles) ? (snap.guestExcludedTitles as string[]) : [];
    rememberMovies(Array.isArray(snap.selectedMovies) ? snap.selectedMovies as Movie[] : []);
    setOnlyMine(snap.onlyMine !== false);
    setPreviews(Array.isArray(snap.previews)
      ? (snap.previews as {poster?: unknown}[]).flatMap((p) => typeof p?.poster === "string" ? [{ poster: p.poster }] : [])
      : []);
    setStep(snap.step==="results" && restoredRecs.length ? "results" : "pick");
  }, [status]);

  // Preferred streaming services — a durable per-device preference, set once
  // and reused for every future results page regardless of sign-in state.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFERRED_PROVIDERS_KEY);
      if (!raw) return;
      const ids = JSON.parse(raw);
      if (Array.isArray(ids)) setPreferredProviders(ids.filter((n) => typeof n === "number"));
    } catch {}
  }, []);

  const handleSavePreferredProviders = (ids: number[]) => {
    setOnlyMine(true);
    setPreferredProviders(ids);
    setShowProvidersPanel(false);
    try { localStorage.setItem(PREFERRED_PROVIDERS_KEY, JSON.stringify(ids)); } catch {}
    if (selectedMember) {
      fetch("/api/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: selectedMember.id, preferredProviders: ids }),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (!guestMode || resettingGuest.current) return;
    if (step !== "pick" && step !== "results") return;
    try {
      const snapshot = JSON.stringify({
        onlyMine, previews,
        guestMaxRating,
        guestRatingTouched,
        contentType,
        step,
        activeGenre,
        activeCategory,
        minDecade,
        discoverFilters,
        activeMood,
        selectedMovies: [...selectedIds].flatMap((id) => seenMoviesRef.current.get(id) ?? []),
        selectedIds: Array.from(selectedIds),
        picksStash,
        gridMovies,
        recommendations: recommendations.map(movie=>({...movie,runtime:summary({id:movie.id,kind:contentType,title:movie.title})?.runtime || movie.runtime})),
        recBuffer,
        seedTitles: seedTitlesRef.current,
        extraPickCount,
        seededContext,
        shownIds: Array.from(shownIdsRef.current),
        guestLikedTitles: guestLikedTitlesRef.current,
        guestExcludedIds: Array.from(guestExcludedIdsRef.current),
        guestExcludedTitles: guestExcludedTitlesRef.current,
        watchRegion: countryOverride,
        savedAt: Date.now(),
      });
      localStorage.setItem(GUEST_STORAGE_KEY,snapshot);
      if (step==="results" && recommendations.length) {
        localStorage.setItem(LAST_RESULTS,snapshot);
        setHasLast(true);
      }
    } catch {}
  }, [guestMode, step, guestMaxRating, guestRatingTouched, contentType, activeGenre, activeCategory, minDecade, selectedIds, picksStash, gridMovies, recommendations, recBuffer, discoverFilters, activeMood, extraPickCount, countryOverride, seededContext, onlyMine, previews, summary]);

  useEffect(() => {
    if (status !== "authenticated" && !guestMode) return;
    if (status === "authenticated") {
      const controller = new AbortController();
      fetch("/api/members", { signal: controller.signal })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok || !Array.isArray(data)) throw new Error("Profiles unavailable");
          if (!controller.signal.aborted) { setMembers(data); setProfileState("ready"); }
        })
        .catch(() => { if (!controller.signal.aborted) setProfileState("error"); });
      return () => controller.abort();
    }
  }, [status, profileAttempt]);

  useEffect(() => {
    if (status !== "authenticated" && !guestMode) return;
    const controller = new AbortController();
    const identity = session?.user?.id;
    const upgraded = new URLSearchParams(window.location.search).has("upgraded");
    async function loadBilling() {
      for (let attempt = 0; attempt < (upgraded ? 5 : 1); attempt++) {
        const response = await fetch("/api/premium", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted) return;
        setIsPremium(Boolean(data.isPremium));
        setMemberLimit(typeof data.memberLimit === "number" ? data.memberLimit : null);
        setBillingIdentity(identity ?? null);
        if (!upgraded) return;
        const placement = getUpgradePlacement();
        if (data.isPremium && ["monthly","yearly","lifetime"].includes(data.plan) && placement && sessionStorage.getItem("nextmovie_results_checkout_started") === "1") {
          trackResults("subscribe", placement, data.plan || "premium");
          sessionStorage.removeItem(UPGRADE_PLACEMENT_KEY);
          sessionStorage.removeItem("nextmovie_results_checkout_started");
          const url = new URL(window.location.href);
          url.searchParams.delete("upgraded");
          window.history.replaceState(window.history.state, "", url);
          return;
        }
        if (!placement) return;
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (controller.signal.aborted) return;
      }
    }
    void loadBilling().catch(() => {});
    return () => controller.abort();
  }, [status, guestMode, session?.user?.id]);

  useEffect(() => {
    try { setSavedKeys(new Set(status==="unauthenticated" ? devicePicks().map(pickKey) : [])); }
    catch { setSaveError("Device storage is unavailable."); }
  }, [status,session?.user?.id,step]);

  useEffect(() => {
    if (status !== "authenticated") return;
    const controller = new AbortController();
    fetch("/api/saved-picks", { signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((result: { picks?: SavedPick[] } | null) => {
        if (result?.picks && !controller.signal.aborted) {
          setSavedKeys(old=>new Set([...old,...result.picks!.map(pickKey)]));
          setSavedTitles((old) => ({ ...Object.fromEntries(result.picks!.map((pick) => [pickKey(pick), pick.title])), ...old }));
        }
      }).catch(() => {});
    return () => controller.abort();
  }, [billingIdentity, isPremium, session?.user?.id, status, step]);

  function openResultsOffer(offer: ResultsOffer) {
    trackResults("tap", offer.placement, offer.id);
    const feature = PICKER_PREMIUM_FEATURES.find((entry) => entry.id === offer.id);
    if (feature) { setPickerOffer(feature); return; }
    setResultsOffer(offer);
  }

  async function saveResult(movie: Movie) {
    await savePick({ id: movie.id, title: movie.title, kind: contentType });
  }

  async function savePick(pick: SavedPick) {
    const movie = { title: pick.title };
    setSavedTitles((old) => ({ [pickKey(pick)]: pick.title, ...old }));
    trackResults("tap", "save_heart");
    setSaveError("");
    const key=pickKey(pick);
    setSavedKeys(old=>new Set(old).add(key));
    try {
      if (status !== "authenticated") {
        updateDevicePick(pick);
        setToast("Saved on this device · "+movie.title);
        trackResults("saved","save_heart","guest");
        return;
      }
      const response = await fetch("/api/saved-picks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pick),
      });
      if (!response.ok) throw new Error();
      setToast("Saved · "+movie.title);
      trackResults("saved", "save_heart");
    } catch {
      setSavedKeys(old=>{const next=new Set(old);next.delete(key);return next;});
      setToast("Couldn’t save this pick. Please try again.");
      setSaveError("Couldn’t save this pick. Please try again.");
    }
  }

  // Capture a ?genre=<id>[&type=show] link (from /genres' "Browse X" cards)
  // or a ?mood=<text>[&type=show] link (from a blog post's "get picks like
  // these" links) into sessionStorage so either survives both the guest
  // flow and a full page navigation through Google sign-in, then clean
  // the URL.
  function capturePickerContext() {
    try {
      const params = new URLSearchParams(window.location.search);
      const genre = params.get("genre");
      const movie = params.get("movie");
      if (movie && /^\d+$/.test(movie)) {
        sessionStorage.setItem("nextmovie_pending_movie", movie);
        // ?like=1 ("More movies like this"): also add two similar titles and start the picks.
        if (params.get("like") === "1") sessionStorage.setItem("nextmovie_pending_like", "1");
        else sessionStorage.removeItem("nextmovie_pending_like");
      }
      const mood = params.get("mood");
      const provider = params.get("provider");
      if (provider && /^\d+$/.test(provider)) sessionStorage.setItem("nextmovie_pending_provider", provider);
      const type = params.get("type") === "show" ? "show" : "movie";
      const authErrorCode = params.get("error");
      if (genre && /^\d+$/.test(genre)) {
        sessionStorage.setItem(PENDING_GENRE_KEY, JSON.stringify({ genreId: genre, type }));
      }
      if (mood) {
        sessionStorage.setItem(PENDING_MOOD_KEY, JSON.stringify({ mood, type }));
      }
      if (authErrorCode) {
        // NextAuth's pages.error is set to "/", so a failed sign-in lands
        // back here with ?error=<code> — previously silently dropped,
        // which looked exactly like "nothing happens when I click sign in".
        setAuthError(AUTH_ERROR_MESSAGES[authErrorCode] || AUTH_ERROR_MESSAGES.Default);
      }
      if (genre || mood || provider || movie || params.get("like") || authErrorCode) {
        window.history.replaceState(window.history.state, "", window.location.pathname);
      }
    } catch {}
  }

  useEffect(() => {
    if (status !== "loading") capturePickerContext();
  }, [status]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  const loadGrid = async (page = 1, append = false, genreId?: string | null, typeOverride?: "movie" | "show", maxRatingOverride?: string | null, providerOverride?: number) => {
    if (page === 1) {
      setLoadingGrid(true);
      setGridExhausted(false);
    } else {
      setLoadingMore(true);
    }
    try {
      const base = (typeOverride || contentType) === "show" ? "/api/shows" : "/api/movies";
      const effectiveMaxRating = maxRatingOverride !== undefined ? maxRatingOverride : (selectedMember?.max_rating || guestMaxRating);
      const params = new URLSearchParams({ page: String(page) });
      if (genreId) params.set("genre", genreId);
      const providerId = providerOverride ?? discoverFilters.providerId;
      if (providerId && base === "/api/movies") params.set("providerId", String(providerId));
      if (effectiveMaxRating && effectiveMaxRating !== "ALL") params.set("maxRating", effectiveMaxRating);
      const res = await fetch(`${base}/popular-grid?${params}`);
      const data = await res.json();
      const newMovies: Movie[] = data.movies || [];
      rememberMovies(newMovies);
      if (append) {
        const existingIds = new Set(gridMovies.map((m: Movie) => m.id));
        const unique = newMovies.filter((m: Movie) => !existingIds.has(m.id));
        setGridExhausted(unique.length === 0);
        setGridMovies((prev: Movie[]) => {
          const prevIds = new Set(prev.map((m: Movie) => m.id));
          return [...prev, ...newMovies.filter((m: Movie) => !prevIds.has(m.id))];
        });
      } else {
        setGridMovies(newMovies);
      }
      setGridPage(page);
    } catch {
      setError("Couldn't load movies. Please try again.");
    }
    setLoadingGrid(false);
    setLoadingMore(false);
  };

  // Defensive ceiling only — never shown to the user as a countdown. Real
  // exhaustion is driven by gridExhausted (the API actually running dry).
  const MAX_SHOW_MORE_PAGES = 20;

  const handleShowMore = () => {
    if (showMoreCount >= MAX_SHOW_MORE_PAGES || gridExhausted || loadingMore) return;
    setShowMoreCount((c: number) => c + 1);
    loadGrid(gridPage + 1, true, activeGenre);
  };

  const handleGenreChange = (genreId: string | null) => {
    setActiveGenre(genreId);
    setGridPage(1);
    setShowMoreCount(0);
    loadGrid(1, false, genreId);
  };

  const handleContentTypeChange = (type: "movie" | "show") => {
    if (type === contentType) return;

    // Stash the type we're leaving as full Movie objects (not just ids) so
    // restoring them later can't be corrupted by a same-numeric-id title of
    // the other content type overwriting seenMoviesRef while we're away.
    const outgoingPicks = Array.from(selectedIds)
      .map((id) => seenMoviesRef.current.get(id))
      .filter((m): m is Movie => Boolean(m))
      .map((movie) => ({ movie }));
    setPicksStash((prev) => ({ ...prev, [contentType]: outgoingPicks }));

    const incomingPicks = picksStash[type] || [];
    rememberMovies(incomingPicks.map((p) => p.movie));

    setContentType(type);
    setActiveGenre(null);
    setGridPage(1);
    setShowMoreCount(0);
    setSelectedIds(new Set(incomingPicks.map((p) => p.movie.id)));
    setSearchMode("browse");
    setSearchQuery("");
    setSearchResults([]);
    setPersonResults([]);
    setActivePerson(null);
    setPersonMovies([]);
    loadGrid(1, false, null, type);
  };

  // Tracks the most recently typed query so a slow response for an older
  // query can never overwrite the results of a newer one that's since
  // superseded it (the debounce below cancels pending timers, but an
  // already-in-flight fetch can still resolve out of order).
  const latestSearchQueryRef = useRef("");

  const runSearch = useCallback(async (query: string) => {
    if (query.trim().length < 2) {
      setSearchResults([]);
      setPersonResults([]);
      setSearchLoading(false);
      return;
    }
    try {
      const effectiveMaxRating = selectedMember?.max_rating || guestMaxRating;
      const params = new URLSearchParams({ q: query });
      if (effectiveMaxRating && effectiveMaxRating !== "ALL") params.set("maxRating", effectiveMaxRating);
      const [titleRes, personRes] = await Promise.all([
        fetch(`${apiBase}/search?${params}`),
        contentType === "movie" ? fetch(`/api/people/search?q=${encodeURIComponent(query)}`) : Promise.resolve(null),
      ]);
      const titles: Movie[] = await titleRes.json();
      if (query !== latestSearchQueryRef.current) return; // superseded — discard
      rememberMovies(titles);
      const exact = (m:Movie)=>Number(m.title.trim().toLowerCase()===query.trim().toLowerCase());
      setSearchResults([...titles].sort((a,b)=>exact(b)-exact(a)));
      if (personRes) {
        const people = await personRes.json();
        if (query !== latestSearchQueryRef.current) return;
        setPersonResults(Array.isArray(people) ? people : []);
      } else {
        setPersonResults([]);
      }
    } catch {
      if (query === latestSearchQueryRef.current) {
        setSearchResults([]);
        setPersonResults([]);
      }
    }
    if (query === latestSearchQueryRef.current) setSearchLoading(false);
  }, [apiBase, contentType, selectedMember, guestMaxRating]);

  useEffect(() => {
    if (searchMode !== "search") return;
    latestSearchQueryRef.current = searchQuery;
    // Loading state starts the instant the query changes, not after the
    // debounce — otherwise stale results (or a false empty state) show
    // for the whole 350ms gap before the new fetch even begins.
    setSearchLoading(true);
    const handle = setTimeout(() => runSearch(searchQuery), 350);
    return () => clearTimeout(handle);
  }, [searchQuery, searchMode, runSearch]);

  const handleSelectPerson = async (person: { id: number; name: string }) => {
    if (!hasFeature("person")) {
      setUpsellFeature(`Search by actor or director — see every ${person.name} title in one place`);
      return;
    }
    setActivePerson(person);
    setSearchMode("person");
    setPersonLoading(true);
    try {
      const params = new URLSearchParams({ personId: String(person.id), rewardDay: localDay() });
      if (selectedMember?.id) params.set("memberId", String(selectedMember.id));
      const res = await fetch(`/api/movies/person?${params}`);
      if (res.status === 403) {
        setUpsellFeature(`Search by actor or director — see every ${person.name} title in one place`);
        setSearchMode("search");
        setPersonLoading(false);
        return;
      }
      const movies: Movie[] = await res.json();
      rememberMovies(movies);
      setPersonMovies(movies);
    } catch {
      setPersonMovies([]);
    }
    setPersonLoading(false);
  };

  const handleBackToDiscovery = () => {
    setSearchMode("browse");
    setSearchQuery("");
    setSearchResults([]);
    setPersonResults([]);
    setActivePerson(null);
    setPersonMovies([]);
  };

  const MOOD_PRESETS: { display: string; value: string }[] = [
    { display: "Make me laugh 😂", value: "Make me laugh" },
    { display: "Scare me 😱", value: "Scare me" },
    { display: "Make me cry 😭", value: "Make me cry" },
    { display: "Date night 💕", value: "Date night" },
    { display: "Mind-bending 🤯", value: "Mind-bending" },
    { display: "Feel-good ☀️", value: "Feel-good" },
    { display: "Edge of my seat 😬", value: "Edge of my seat" },
    { display: "Cozy & comforting 🛋️", value: "Cozy & comforting" },
    { display: "Something epic 🗡️", value: "Something epic" },
    { display: "Nostalgic 📼", value: "Nostalgic" },
    { display: "Weird & different 🌀", value: "Weird & different" },
    { display: "Inspiring 💪", value: "Inspiring" },
  ];

  const hasFeature = (feature: string) => isPremium || dailyUnlocked.has(feature);
  // One ad a day adds one saved session on top of the free ones.
  const categoryAllowance = FREE_CATEGORY_LIMIT + (dailyUnlocked.has("session") ? 1 : 0);

  /** Free profiles keep FREE_CATEGORY_LIMIT saved sessions; a new one beyond that needs Premium. */
  const categoryBlocked = (category: string) => {
    if (!selectedMember || everyone || guestMode || isPremium) return false;
    const known = savedCategories.some((entry) => entry.category === category && entry.content_type === contentType);
    if (known || savedCategories.length < categoryAllowance) return false;
    // Today's extra session is already used: the daily cap.
    if (dailyUnlocked.has("session")) trackReward("reward_daily_cap", "session");
    setShowMoodPanel(false);
    setCategoryLimitOpen(true);
    return true;
  };

  const rememberCategory = (category: string) => {
    if (!selectedMember || everyone) return;
    setSavedCategories((sessions) => sessions.some((entry) => entry.category === category && entry.content_type === contentType)
      ? sessions
      : [{ category, content_type: contentType, count: 0, updated_at: new Date().toISOString() }, ...sessions]);
  };

  const handleMoodSubmit = async (mood: string) => {
    if (!mood.trim()) return;
    if (guestMode && !selectedMember && !guestRatingTouched) {
      setShowMoodPanel(false);
      setError("Pick who's watching above before we show you results.");
      return;
    }
    if (categoryBlocked("mood")) return;
    rememberCategory("mood");
    setMoodLoading(true);
    setError(null);
    setShowMoodPanel(false);
    recommendationRequest.current?.controller.abort();
    const controller = new AbortController();
    recommendationRequest.current = { controller, back: "pick" };
    setRecommendationStage(null);
    setStep("loading");
    setActiveMood(mood);
    setActiveCategory("mood");
    setExtraPickCount(0);
    setSeededContext(null);
    seedTitlesRef.current = [];
    setLikedStreak([]);
    setMinDecade(null);
    setEraExhausted(null);
    try {
      const res = await fetch("/api/movies/mood", {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: selectedMember?.id,
          mood,
          category: "mood",
          contentType,
          guestMaxRating,
          // Shown-this-session dedup applies to everyone, signed in or not —
          // a different mood search 30 seconds later shouldn't resurface
          // what the last one just showed.
          excludeIds: Array.from(new Set([...shownIdsRef.current, ...guestExcludedIdsRef.current])),
          excludeTitles: selectedMember ? undefined : guestExcludedTitlesRef.current,
        }),
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      const all = sortByRating(data.movies || []);
      all.forEach((m: Movie) => shownIdsRef.current.add(m.id));
      setRecommendations(all.slice(0, 20));
      setRecBuffer(all.slice(20));
      if(all.length) trackResults("recommendations","mood",String(all.length));
      setStep(all.length > 0 ? "results" : "pick");
      if (all.length === 0) setError("Couldn't find anything for that mood — try describing it differently.");
    } catch {
      if (controller.signal.aborted) return;
      setError("Something went wrong. Please try again.");
      setStep("pick");
    }
    setMoodLoading(false);
  };

  const hasActiveDiscoverFilter = !!(
    discoverFilters.providerId || discoverFilters.language || discoverFilters.originCountry || discoverFilters.minRating || discoverFilters.maxRuntime
  );

  const buildDiscoverParams = useCallback((minYear?: string | null, filters = discoverFilters) => {
    const params = new URLSearchParams();
    if (minYear) params.set("minYear", minYear);
    if (filters.providerId) {
      params.set("providerId", String(filters.providerId));
      if (filters.providerName) params.set("providerName", filters.providerName);
    }
    if (filters.originCountry) params.set("originCountry", filters.originCountry);
    if (filters.language) params.set("language", filters.language);
    if (filters.minRating) params.set("minRating", String(filters.minRating));
    if (filters.maxRuntime) params.set("maxRuntime", String(filters.maxRuntime));
    params.set("rewardDay", localDay());
    if (selectedMember?.id) {
      params.set("memberId", String(selectedMember.id));
    } else if (guestMaxRating) {
      params.set("guestMaxRating", guestMaxRating);
    }
    const excludeIds = Array.from(new Set([...shownIdsRef.current, ...guestExcludedIdsRef.current]));
    if (excludeIds.length > 0) params.set("excludeIds", excludeIds.join(","));
    return params;
  }, [discoverFilters, guestMaxRating, selectedMember?.id]);

  const handleApplyDiscoverFilters = async (filters = discoverFilters) => {
    if (!filters.providerId && !filters.language && !filters.originCountry && !filters.minRating && !filters.maxRuntime) return;
    setDiscoverFilters(filters);
    if (guestMode && !selectedMember && !guestRatingTouched) {
      setError("Pick who's watching above before we show you results.");
      return;
    }
    if (categoryBlocked("filtered")) return;
    rememberCategory("filtered");
    setError(null);
    recommendationRequest.current?.controller.abort();
    const controller = new AbortController();
    recommendationRequest.current = { controller, back: "pick" };
    setRecommendationStage(null);
    setExtraPickCount(0);
    setSeededContext(null);
    seedTitlesRef.current = [];
    setStep("loading");
    setActiveMood(null);
    setActiveCategory("filtered");
    setLikedStreak([]);
    setMinDecade(null);
    setEraExhausted(null);
    try {
      const params = buildDiscoverParams(undefined, filters);
      const res = await fetch(`/api/movies/discover?${params}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.status === 403) {
        setUpsellFeature("Filter by language, rating, or runtime — see exactly the movies you want");
        setStep("pick");
        return;
      }
      const data = await res.json();
      if (controller.signal.aborted) return;
      const all: Movie[] = data.movies || [];
      if(all.length) trackResults("recommendations","filter",String(all.length));
      all.forEach((m: Movie) => shownIdsRef.current.add(m.id));
      setRecommendations(all);
      setRecBuffer([]);
      setStep(all.length > 0 ? "results" : "pick");
      if (all.length === 0) setError("No matches for those filters — try loosening one.");
    } catch {
      if (controller.signal.aborted) return;
      setError("Something went wrong. Please try again.");
      setStep("pick");
    }
  };

  const openPendingMovie = (maxRating = guestMaxRating) => {
    const id = Number(sessionStorage.getItem("nextmovie_pending_movie"));
    const like = sessionStorage.getItem("nextmovie_pending_like") === "1";
    sessionStorage.removeItem("nextmovie_pending_movie");
    sessionStorage.removeItem("nextmovie_pending_like");
    if (!id) return false;
    setPickView("pick");
    // "More movies like this": Pick 3 in the movie's category with the movie already picked as 1 of 3.
    const category = like ? consumePendingGenre() : null;
    const genreId = category?.type === "movie" ? category.genreId : null;
    setContentType("movie");
    setActiveGenre(genreId);
    setStep("pick");
    const grid = loadGrid(1, false, genreId, "movie", maxRating);
    fetch(`/api/movies/details?movieId=${id}`)
      .then(async (response) => response.ok ? response.json() : null)
      .then(async (movie: Movie | null) => {
        await grid;
        if (movie?.id !== id) return;
        // For "More movies like this" the movie is only the starting point; the results still follow the age cap.
        if (!like && !isMovieAllowed(movie.certification, maxRating === "ALL" ? null : maxRating as MaxRating | null)) {
          setError("This movie is above the current age cap or has no rating. You can choose another pick below.");
          return;
        }
        rememberMovies([movie]);
        setSelectedIds(new Set([id]));
        setGridMovies((current) => [movie, ...current.filter((item) => item.id !== id)]);
      })
      .catch(() => {});
    return true;
  };

  const handleSelectMember = async (member: Member) => {
    setEveryone(false);
    setArchivedSession(null);
    setArchiveError("");
    setSelectedMember(member);
    if (session?.user?.id) sessionStorage.setItem(`nextmovie_profile_${session.user.id}`, String(member.id));
    setSelectedIds(new Set());
    setRecommendations([]);
    setRecBuffer([]);

    setPreferredProviders([]);
    if (member.preferred_providers) {
      try {
        const ids = JSON.parse(member.preferred_providers);
        if (Array.isArray(ids) && ids.length > 0) setPreferredProviders(ids.filter((n) => typeof n === "number"));
      } catch {}
    }

    // A mood link (e.g. from a blog post) pre-fills and opens the mood
    // panel — it doesn't take over the step on its own, so it composes
    // with whichever branch below actually decides the step.
    if (openPendingMovie(member.max_rating || defaultMaxRatingForAge(member.age))) return;
    const pendingMood = consumePendingMood();
    if (pendingMood) {
      setMoodText(pendingMood.mood);
      setShowMoodPanel(true);
    }

    // A genre link (e.g. from /genres) takes priority over "Welcome back" —
    // clicking "Browse Action" is an explicit intent to go straight to it.
    const pending = consumePendingGenre();
    if (pending) {
      setContentType(pending.type);
      setActiveGenre(pending.genreId);
      setStep("pick");
      loadGrid(1, false, pending.genreId, pending.type, member.max_rating || defaultMaxRatingForAge(member.age));
      return;
    }

    if (pendingMood) {
      setContentType(pendingMood.type);
      setStep("pick");
      loadGrid(1, false, null, pendingMood.type, member.max_rating || defaultMaxRatingForAge(member.age));
      return;
    }

    const provider = consumePendingProvider();
    if (provider) {
      setContentType("movie");
      setDiscoverFilters({ providerId: provider, providerName: providersForRegion(countryOverride).find((item) => item.id === provider)?.name });
      setStep("pick");
      loadGrid(1, false, null, "movie", member.max_rating || defaultMaxRatingForAge(member.age), provider);
      return;
    }

    setSavedCategories([]);
    try {
      const res = await fetch(`/api/session/categories?memberId=${member.id}`);
      const cats: SavedSession[] = await res.json();
      setSavedCategories(Array.isArray(cats) ? cats : []);
      if (Array.isArray(cats) && cats.length > 0) {
        setStep("saved-genres");
        return;
      }
    } catch {}

    setStep("pick");
    loadGrid(1, false, null, undefined, member.max_rating || defaultMaxRatingForAge(member.age));
  };

  async function updateSavedSession(entry: SavedSession, archive: boolean): Promise<boolean> {
    if (!selectedMember || archivePending) return false;
    setArchivePending(true);
    setArchiveError("");
    const params = new URLSearchParams({
      memberId: String(selectedMember.id), category: entry.category, contentType: entry.content_type,
    });
    try {
      const response = await fetch(`/api/session/categories?${params}`, { method: archive ? "DELETE" : "PATCH" });
      if (!response.ok) throw new Error("Archive request failed");
      if (archive) {
        setSavedCategories((sessions) => sessions.filter((session) =>
          session.category !== entry.category || session.content_type !== entry.content_type
        ));
        setArchivedSession(entry);
      } else {
        setSavedCategories((sessions) => [...sessions, entry].sort((a, b) =>
          (b.updated_at ?? "").localeCompare(a.updated_at ?? "")
        ));
        setArchivedSession(null);
      }
      return true;
    } catch {
      setArchiveError(archive ? "Couldn’t archive this session. Please try again." : "Couldn’t restore this session. Please try again.");
      return false;
    } finally {
      setArchivePending(false);
    }
  }

  const loadSavedGenre = async (category: string, savedType: "movie" | "show" = "movie") => {
    if (!selectedMember) return;
    setContentType(savedType);
    setActiveCategory(category);
    setLikedStreak([]);
    recommendationRequest.current?.controller.abort();
    const controller = new AbortController();
    recommendationRequest.current = { controller, back: "saved-genres" };
    setRecommendationStage(null);
    setExtraPickCount(0);
    setSeededContext(null);
    seedTitlesRef.current = [];
    setStep("loading");
    const base = savedType === "show" ? "/api/shows" : "/api/movies";

    try {
      const res = await fetch(`/api/session?memberId=${selectedMember.id}&category=${encodeURIComponent(category)}&contentType=${savedType}`, { signal: controller.signal });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (data.activeRecommendations && data.activeRecommendations.length > 0) {
        const saved = data.activeRecommendations.map((r: Record<string, unknown>) => ({
          id: Number(r.tmdb_id),
          title: String(r.title),
          poster_path: r.poster_path ? String(r.poster_path) : null,
          vote_average: Number(r.vote_average || 0),
          certification: r.certification ? String(r.certification) : undefined,
          overview: r.overview ? String(r.overview) : undefined,
          release_date: r.release_date ? String(r.release_date) : undefined,
          reason: r.reason ? String(r.reason) : undefined,
        }));
        setRecommendations(saved);
        setRecBuffer([]);
        setStep("results");
        return;
      }

      // No active recs but user has history — fetch more via TMDB (free)
      const moreRes = await fetch(`${base}/more-like`, {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: selectedMember.id, category, minDecade }),
      });
      const moreData = await moreRes.json();
      if (controller.signal.aborted) return;
      const fresh: Movie[] = sortByRating(moreData.movies || []);
      if (fresh.length > 0) {
        setRecommendations(fresh.slice(0, 20));
        setRecBuffer(fresh.slice(20));
        setStep("results");
        return;
      }
    } catch {
      if (controller.signal.aborted) return;
    }

    setStep("pick");
    setActiveGenre(category === "for-you" ? null : category);
    loadGrid(1, false, category === "for-you" ? null : category, savedType);
  };

  const handleEveryone = () => {
    const caps = ["G", "PG", "PG-13", "R", "NC-17", "ALL"];
    const cap = caps.find((rating) => members.some((member) => (member.max_rating || defaultMaxRatingForAge(member.age)) === rating)) || "PG";
    setSelectedMember(null);
    if (session?.user?.id) sessionStorage.setItem(`nextmovie_profile_${session.user.id}`, "everyone");
    setEveryone(true);
    setGuestMaxRating(cap);
    setGuestRatingTouched(true);
    setActiveGenre(null);
    handleStartOver(false);
    if (openPendingMovie(cap)) return;
    const mood = consumePendingMood();
    if (mood) {
      setContentType(mood.type);
      setMoodText(mood.mood);
      setShowMoodPanel(true);
    }
    const pending = consumePendingGenre();
    const provider = consumePendingProvider();
    if (pending) {
      setContentType(pending.type);
      setActiveGenre(pending.genreId);
    }
    if (provider) {
      setContentType("movie");
      setDiscoverFilters({ providerId: provider, providerName: providersForRegion(countryOverride).find((item) => item.id === provider)?.name });
    }
    loadGrid(1, false, pending?.genreId ?? null, provider ? "movie" : pending?.type ?? mood?.type, cap, provider);
  };

  const handleGuestStart = () => {
    hasRestoredGuestRef.current = true;
    capturePickerContext();
    setGuestMode(true);
    if (openPendingMovie()) return;
    setSelectedIds(new Set());
    setRecommendations([]);
    const pending = consumePendingGenre();
    const pendingMood = consumePendingMood();
    if (pending) {
      setContentType(pending.type);
      setActiveGenre(pending.genreId);
      setStep("pick");
      loadGrid(1, false, pending.genreId, pending.type, guestMaxRating);
    } else if (pendingMood) {
      setContentType(pendingMood.type);
      setStep("pick");
      loadGrid(1, false, null, pendingMood.type, guestMaxRating);
    } else {
      const provider = consumePendingProvider();
      setStep("pick");
      if (provider) {
        setContentType("movie");
        setDiscoverFilters({ providerId: provider, providerName: providersForRegion(countryOverride).find((item) => item.id === provider)?.name });
      }
      loadGrid(1, false, null, provider ? "movie" : undefined, guestMaxRating, provider);
    }
    if (pendingMood) {
      setMoodText(pendingMood.mood);
      setShowMoodPanel(true);
    }
  };

  useEffect(() => {
    if (!session?.user?.id || profileState !== "ready" || step !== "select-member") return;
    if (![PENDING_GENRE_KEY, PENDING_MOOD_KEY, "nextmovie_pending_provider", "nextmovie_pending_movie"]
      .some((key) => sessionStorage.getItem(key))) return;
    const profile = sessionStorage.getItem(`nextmovie_profile_${session.user.id}`);
    if (profile === "everyone") {
      handleEveryone();
    } else {
      const member = members.find((item) => String(item.id) === profile);
      if (member) void handleSelectMember(member);
    }
  });

  useEffect(() => {
    const handlePop = () => {
      if (!window.history.state?.nextMoviePicker) return;
      recommendationRequest.current?.controller.abort();
      const destination = window.history.state.nextMoviePicker;
      if (destination !== "pick" && destination !== "results") return;
      setError(null);
      setStep(destination);
      if (destination === "pick" && gridMovies.length === 0) void loadGrid(1, false, activeGenre);
    };
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  });

  useEffect(() => {
    if (step !== "results" || window.history.state?.nextMoviePicker === "results") return;
    window.history.replaceState({ ...window.history.state, nextMoviePicker: "pick" }, "");
    window.history.pushState({ ...window.history.state, nextMoviePicker: "results" }, "");
  }, [step]);

  const changePickerCountry = (region: WatchRegion) => {
    activeCountry.current = region;
    if (step === "results") {
      const ids = [...new Set([...recommendations, ...recBuffer].map((movie) => movie.id))];
      void Promise.all(ids.map(async (id) => {
        const query = contentType === "show" ? `showId=${id}` : `movieId=${id}`;
        try {
          const response = await fetch(`${apiBase}/providers?${query}`);
          return [id, response.ok ? await response.json() as Movie["providers"] : undefined] as const;
        } catch {
          return [id, undefined] as const;
        }
      })).then((entries) => {
        if (activeCountry.current !== region) return;
        const providers = new Map(entries);
        const update = (movies: Movie[]) => movies.map((movie) =>
          providers.has(movie.id) ? { ...movie, providers: providers.get(movie.id) } : movie);
        setRecommendations(update);
        setRecBuffer(update);
      });
    }
    const available = providersForRegion(region);
    const provider = available.find((item) => item.id === discoverFilters.providerId);
    if (discoverFilters.providerId && !provider) {
      setDiscoverFilters(({ providerId: _id, providerName: _name, ...filters }) => filters);
    }
    if (step === "pick") void loadGrid(1, false, activeGenre, undefined, undefined, provider?.id ?? 0);
  };

  const GUEST_RATING_TIERS: { value: string; label: string; desc: string; icon: string }[] = [
    { value: "G", label: "Kids", desc: "G-rated only", icon: "🧸" },
    { value: "PG", label: "Whole Family", desc: "G & PG — safe to watch together", icon: "🏡" },
    { value: "PG-13", label: "Teens", desc: "Up to PG-13", icon: "🎒" },
    { value: "ALL", label: "Adults", desc: "No restrictions", icon: "🎟️" },
  ];

  const handleGuestRatingSelect = (rating: string, refreshGrid = true) => {
    setGuestMaxRating(rating);
    setGuestRatingTouched(true);
    setGuestRatingExpanded(false);
    setError(null);
    if (refreshGrid) void loadGrid(1, false, activeGenre, undefined, rating);
  };

  const toggleMovie = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_PICK_COUNT) next.add(id);
      return next;
    });
  };

  const handleGetRecommendations = async (confirmedRating?: string) => {
    const picked = Array.from(selectedIds)
      .map((id) => seenMoviesRef.current.get(id))
      .filter((m): m is Movie => Boolean(m));
    const moviePicks = picked.map((m: Movie) => ({ tmdbId: m.id, title: m.title }));
    const titles = picked.map((m: Movie) => m.title);

    if (titles.length < MIN_PICK_COUNT) {
      setSelectedIds(new Set(picked.map((movie) => movie.id)));
      setError(`Some picks couldn’t be restored. Select at least ${MIN_PICK_COUNT} titles to continue.`);
      return;
    }
    if (guestMode && !selectedMember && !guestRatingTouched && !confirmedRating) {
      const dialog = findMoviesAudienceDialog.current;
      if (dialog && !dialog.open) dialog.showModal();
      return;
    }
    if (categoryBlocked(activeGenre || "for-you")) return;
    rememberCategory(activeGenre || "for-you");

    recommendationRequest.current?.controller.abort();
    const controller = new AbortController();
    recommendationRequest.current = { controller, back: "pick" };
    setRecommendationStage(0);
    setAiPending(false);
    setStep("loading");
    setError(null);
    setMinDecade(null);
    setEraExhausted(null);

    const category = activeGenre || "for-you";
    setActiveCategory(category);
    setActiveMood(null);
    setLikedStreak([]);
    seedTitlesRef.current = titles;
    setExtraPickCount(0);
    setSeededContext(null);

    try {
      const res = await fetch(`${apiBase}/for-you`, {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: RECOMMENDATION_STREAM_TYPE },
        body: JSON.stringify({
          movieTitles: titles,
          moviePicks,
          providerId: discoverFilters.providerId,
          preferredProviderIds: preferredProviders,
          memberId: selectedMember?.id,
          category,
          genreName: activeGenre ? genreMapFor(contentType)[activeGenre] : undefined,
          minDecade: null,
          guestMaxRating: confirmedRating ?? guestMaxRating,
          excludeIds: contentType === "movie" ? Array.from(guestExcludedIdsRef.current)
            : Array.from(new Set([...shownIdsRef.current, ...guestExcludedIdsRef.current])),
          shownIds: contentType === "movie" ? Array.from(shownIdsRef.current) : undefined,
          excludeTitles: selectedMember ? undefined : guestExcludedTitlesRef.current,
        }),
      });
      // Early picks: show results right away and keep the top spot for the AI picks.
      let early: Movie[] | null = null;
      earlyShown.current = false;
      const data = await readRecommendationProgress<{ movies: Movie[]; alternatives?: Movie[]; previews?: {poster:string}[]; extraPickCount?: number; context?: SeededMovieContext }>(res, (stage) => {
        if (!controller.signal.aborted) setRecommendationStage(stage);
      }, (partial) => {
        const movies = (partial as { movies?: Movie[] })?.movies;
        if (controller.signal.aborted || !movies?.length) return;
        early = movies;
        earlyShown.current = true;
        movies.forEach((m) => shownIdsRef.current.add(m.id));
        setOnlyMine(true);
        setRecommendations(movies);
        setRecBuffer([]);
        setAiPending(true);
        setStep("results");
        window.scrollTo({ top: 0 });
      });
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error("Recommendations unavailable");
      setAiPending(false);
      const all = early ? mergeAiPicks(early, data.movies || []) : (data.movies || []);
      if(all.length) trackResults("recommendations","picker",String(all.length));
      all.forEach((m: Movie) => shownIdsRef.current.add(m.id));
      setOnlyMine(true);
      setExtraPickCount(data.extraPickCount ?? 0);
      setPreviews(data.previews ?? []);
      setSeededContext(data.context ?? null);
      setRecommendations([...all,...(data.alternatives || []).map(movie=>({...movie,wideOnly:true}))]);
      setRecBuffer([]);
      setStep(all.length ? "results" : "pick");
      if (!all.length) {
        if (data.context?.providerId) {
          setError(`No eligible picks were found on ${discoverFilters.providerName || "the selected service"} in ${WATCH_REGIONS[data.context.region]}. Choose Any platform to check other services.`);
        } else if (data.context) {
          setError(`No released movies with watch listings in ${WATCH_REGIONS[data.context.region]} met ${data.context.maxRating ? `the ${data.context.maxRating} rating cap` : "your search filters"} after broadening. Try different picks.`);
        } else {
          setError("No matches for these picks and filters. Try a different title or service.");
        }
      }
    } catch {
      if (controller.signal.aborted) return;
      setAiPending(false);
      // Early picks are already on screen: keep them rather than sending people back to Pick.
      if (earlyShown.current) return;
      setError("Something went wrong. Please try again.");
      setStep("pick");
    }
  };

  /**
   * Final picks after early ones were shown. The AI's best pick takes the reserved top spot; the other AI picks go
   * just below what's on screen, so cards someone is reading don't move. Cards already shown keep their place, and
   * the list keeps the final length (free 20 / Premium 30) by dropping from the end.
   */
  function mergeAiPicks(early: Movie[], final: Movie[]): Movie[] {
    const ai = final.filter((movie) => (movie as Movie & { recommendationSource?: string }).recommendationSource === "ai");
    const shown = new Set(early.map((movie) => movie.id));
    const newAi = ai.filter((movie) => !shown.has(movie.id));
    if (!newAi.length) return early.slice(0, final.length || early.length);
    const [top, ...rest] = newAi;
    // Insert before the first early card still below the bottom of the screen. If none are drawn yet,
    // nothing has been seen, so the AI picks go straight after the top spot.
    let insertAt = 0;
    if (typeof document !== "undefined") {
      const cards = early.map((movie) => document.querySelector(`[data-rec-id="${movie.id}"]`));
      if (cards.some(Boolean)) {
        const index = cards.findIndex((card) => !card || card.getBoundingClientRect().top > window.innerHeight);
        insertAt = index >= 0 ? index : early.length;
      }
    }
    const merged = [top, ...early.slice(0, insertAt), ...rest, ...early.slice(insertAt)];
    // Keep the final length by dropping early (TMDB) cards from the end, never AI picks.
    const target = Math.max(final.length, newAi.length);
    for (let i = merged.length - 1; merged.length > target && i >= 0; i--) {
      if (!newAi.includes(merged[i])) merged.splice(i, 1);
    }
    return merged;
  }

  const fetchMoreRecs = useCallback(async (decadeOverride?: string | null) => {
    if (fetchingMore) return;
    const effectiveDecade = decadeOverride !== undefined ? decadeOverride : minDecade;

    if (activeCategory !== "filtered" && !activeMood && !selectedMember && seedTitlesRef.current.length === 0 && guestLikedTitlesRef.current.length < 3) return;

    setFetchingMore(true);
    setEraExhausted(null);
    try {
      let fresh: Movie[] = [];

      if (activeCategory === "filtered") {
        const response = await fetch(`/api/movies/discover?${buildDiscoverParams(effectiveDecade)}`);
        if (!response.ok) throw new Error("Filters unavailable");
        const data = await response.json();
        fresh = data.movies || [];
      } else if (activeMood) {
        // Mood results have no "liked" seed history to query more-like with —
        // re-ask the same mood, now scoped to the era and excluding what's
        // already been shown.
        const res = await fetch("/api/movies/mood", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: selectedMember?.id,
            mood: activeMood,
            category: activeCategory,
            contentType,
            guestMaxRating,
            minDecade: effectiveDecade,
            excludeIds: Array.from(new Set([...shownIdsRef.current, ...guestExcludedIdsRef.current])),
            excludeTitles: selectedMember ? undefined : guestExcludedTitlesRef.current,
          }),
        });
        const data = await res.json();
        fresh = sortByRating(data.movies || []).filter((m: Movie) => !shownIdsRef.current.has(m.id));
      } else if (selectedMember) {
        const res = await fetch(`${apiBase}/more-like`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: selectedMember.id,
            category: activeCategory,
            minDecade: effectiveDecade,
          }),
        });
        const data = await res.json();
        fresh = sortByRating(data.movies || []);
      } else {
        // Guests have no saved history for more-like to query — reuse the
        // original picks (+ anything liked this session) as fresh AI seeds
        const combinedSeeds = [...new Set([...seedTitlesRef.current, ...guestLikedTitlesRef.current])];
        const res = await fetch(`${apiBase}/for-you`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            movieTitles: combinedSeeds,
            category: activeCategory,
            providerId: discoverFilters.providerId,
            preferredProviderIds: preferredProviders,
            genreName: activeGenre ? genreMapFor(contentType)[activeGenre] : undefined,
            minDecade: effectiveDecade,
            guestMaxRating,
            excludeIds: Array.from(new Set([...shownIdsRef.current, ...guestExcludedIdsRef.current])),
            excludeTitles: guestExcludedTitlesRef.current,
          }),
        });
        const data = await res.json();
        fresh = (data.movies || []).filter((m: Movie) => !shownIdsRef.current.has(m.id));
      }

      // Honest end-state: we fetched, and nothing new matches this era.
      const existingIds = new Set([...recommendations, ...recBuffer].map((m) => m.id));
      const newMatchingEra = fresh.filter((m) => !existingIds.has(m.id) && passesDecade(m, effectiveDecade));
      if (effectiveDecade && newMatchingEra.length === 0) {
        setEraExhausted(effectiveDecade);
      }

      fresh.forEach((m: Movie) => shownIdsRef.current.add(m.id));

      setRecommendations((prev: Movie[]) => {
        const existingIds = new Set(prev.map((m: Movie) => m.id));
        const newOnes = fresh.filter((m: Movie) => !existingIds.has(m.id));
        return [...prev, ...newOnes.slice(0, 5)];
      });
      setRecBuffer((prev: Movie[]) => {
        const allIds = new Set(prev.map((m: Movie) => m.id));
        const extra = fresh.filter((m: Movie) => !allIds.has(m.id)).slice(5);
        return [...prev, ...extra];
      });
    } catch {}
    setFetchingMore(false);
  }, [selectedMember, activeCategory, activeGenre, activeMood, fetchingMore, minDecade, apiBase, contentType, guestMaxRating, recommendations, recBuffer, buildDiscoverParams, discoverFilters.providerId, preferredProviders]);

  const LIKE_STREAK_THRESHOLD = 5;

  const regenerateFromLikes = useCallback(async (titles: string[]) => {
    if (!selectedMember || activeCategory === "filtered") return;
    setRefining(true);
    try {
      const res = await fetch(`${apiBase}/for-you`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieTitles: titles,
          memberId: selectedMember.id,
          category: activeCategory,
          genreName: activeGenre ? genreMapFor(contentType)[activeGenre] : undefined,
          minDecade,
        }),
      });
      const data = await res.json();
      const fresh: Movie[] = sortByRating(data.movies || []);
      if (fresh.length > 0) {
        setRecommendations((currentRecs: Movie[]) => {
          const visibleIds = new Set(currentRecs.map((m: Movie) => m.id));
          setRecBuffer(fresh.filter((m: Movie) => !visibleIds.has(m.id)));
          return currentRecs;
        });
      }
    } catch {}
    setRefining(false);
  }, [selectedMember, activeCategory, activeGenre, minDecade, apiBase, contentType]);

  const handleSwipe = useCallback((movie: Movie, direction: "left" | "right", feedbackType: "disliked" | "less_like_this" | "already_watched" = "disliked") => {
    setSwipingId(movie.id);

    setTimeout(() => {
      setRecommendations((prev: Movie[]) => {
        const idx = prev.findIndex((m: Movie) => m.id === movie.id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      });

      // The replacement is computed from a direct read of recBuffer (now a
      // dependency) rather than from inside setRecBuffer's updater. Reading
      // it via an outer `let` set as a side effect of that updater raced
      // against React deferring the updater's execution, so lastSwipe.
      // replacement was always null even when a replacement had been
      // added — Undo could never remove it, and the list grew by one every
      // swipe. Calling other setters from inside an updater would "fix"
      // that but makes the updater impure, which breaks under Strict
      // Mode's double-invocation; this avoids both problems.
      if (recBuffer.length === 0) {
        if (recommendations.filter(m=>!m.wideOnly).length <= 5) fetchMoreRecs();
        setLastSwipe({ movie, direction, replacement: null });
      } else {
        const passing = recBuffer.filter((m: Movie) => passesDecade(m, minDecade));
        const pool = passing.length > 0 ? passing : recBuffer;
        const replacement = sortByRating(pool)[0];
        setRecBuffer((prev: Movie[]) => prev.filter((m: Movie) => m.id !== replacement.id));
        setRecommendations((recs: Movie[]) => [...recs, replacement]);
        if (recBuffer.length - 1 <= 2) fetchMoreRecs();
        setLastSwipe({ movie, direction, replacement });
      }

      setSwipingId(null);
    }, 300);

    if (selectedMember) {
      if (direction === "right") {
        fetch("/api/movies/watched", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberId: selectedMember.id, movie, category: activeCategory, contentType }),
        }).catch(() => {});

        setLikedStreak((prev: string[]) => {
          const next = [...prev, movie.title];
          if (next.length >= LIKE_STREAK_THRESHOLD) {
            regenerateFromLikes(next);
            return [];
          }
          return next;
        });
      } else {
        const isAlreadyWatched = feedbackType === "already_watched";
        fetch("/api/movies/dislike", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: selectedMember.id,
            movie,
            category: activeCategory,
            contentType,
            feedbackType: isAlreadyWatched ? "disliked" : feedbackType,
            action: isAlreadyWatched ? "already_watched" : "dislike",
          }),
        }).catch(() => {});
      }
    } else if (direction === "right") {
      // Guests have no DB — just remember this for seeding future "Load More" fetches
      guestLikedTitlesRef.current = [...guestLikedTitlesRef.current, movie.title].slice(-10);
    } else {
      // Guests have no DB — remember this so Nope/Less-like-this/Already-
      // watched actually stick: excluded from every future fetch for the
      // rest of the session, not just removed from the current list.
      guestExcludedIdsRef.current.add(movie.id);
      guestExcludedTitlesRef.current = [...new Set([...guestExcludedTitlesRef.current, movie.title])].slice(-200);
    }
  }, [selectedMember, activeCategory, fetchMoreRecs, regenerateFromLikes, minDecade, contentType, recBuffer, recommendations]);

  const handleLessLikeThis = useCallback((movie: Movie) => {
    handleSwipe(movie, "left", "less_like_this");
  }, [handleSwipe]);

  const handleAlreadyWatched = useCallback((movie: Movie) => {
    handleSwipe(movie, "left", "already_watched");
  }, [handleSwipe]);

  const handleUndo = useCallback(() => {
    if (!lastSwipe) return;
    const { movie, direction, replacement } = lastSwipe;

    setRecommendations((prev: Movie[]) => {
      const withoutReplacement = replacement ? prev.filter((m: Movie) => m.id !== replacement.id) : prev;
      if (withoutReplacement.some((m: Movie) => m.id === movie.id)) return withoutReplacement;
      return [movie, ...withoutReplacement];
    });

    if (replacement) {
      setRecBuffer((prev: Movie[]) => [replacement, ...prev]);
    }

    if (selectedMember) {
      fetch("/api/movies/undo-swipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: selectedMember.id, movie, category: activeCategory, contentType, direction }),
      }).catch(() => {});
    } else if (direction === "right") {
      guestLikedTitlesRef.current = guestLikedTitlesRef.current.filter((t: string) => t !== movie.title);
    }

    setLastSwipe(null);
  }, [lastSwipe, selectedMember, activeCategory, contentType]);

  // Entering the picker: back from results (or with a genre, mood, service or picks already chosen) opens
  // the Pick view; a fresh start opens Home.
  const previousStep = useRef(step);
  useEffect(() => {
    const from = previousStep.current;
    previousStep.current = step;
    if (step !== "pick" || from === "pick") return;
    if (from === "results" || from === "loading" || activeGenre || showMoodPanel || discoverFilters.providerId || selectedIds.size > 0) {
      setPickView("pick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const handleStartOver = (reload = true) => {
    setSelectedIds(new Set());
    setRecommendations([]);
    setRecBuffer([]);
    setLastSwipe(null);
    setShowMoreCount(0);
    setLikedStreak([]);
    setActiveMood(null);
    setMinDecade(null);
    setEraExhausted(null);
    handleBackToDiscovery();
    seedTitlesRef.current = [];
    setExtraPickCount(0);
    setSeededContext(null);
    setResultsOffer(null);
    setPreviews([]);
    // Deliberately NOT clearing shownIdsRef — it accumulates for the whole
    // session so "Pick Again" (and any other fresh search) doesn't forget
    // what's already been shown and start repeating it.
    guestLikedTitlesRef.current = [];
    setStep("pick");
    if (reload) {
      setActiveGenre(null);
      setActiveCategory("for-you");
      setDiscoverFilters({});
      void loadGrid(1, false, null, undefined, undefined, 0);
    }
  };

  const handleBackToGenres = () => {
    if (selectedMember) {
      handleSelectMember(selectedMember);
    } else {
      handleStartOver();
    }
  };

  const handleDecadeChange = (decade: string | null) => {
    const next = decade === minDecade ? null : decade;
    setMinDecade(next);
    setEraExhausted(null);
    const remaining = recommendations.filter((m: Movie) => passesDecade(m, next));
    if (next && remaining.length < 3) fetchMoreRecs(next);
  };

  const handleAddMember = async (name: string, avatar: string, age: number | null, maxRating: string) => {
    setProfileActionError("");
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, avatar, age, maxRating }),
    });
    const member = await res.json();
    if (!res.ok) {
      if (member.error === "PREMIUM_REQUIRED") setUpsellFeature(PROFILE_LIMIT_MESSAGE);
      else setProfileActionError("Couldn’t add that profile. Please try again.");
      return;
    }
    setMembers((prev: Member[]) => [...prev, member]);
  };

  const handleDeleteMember = async (memberId: number) => {
    await fetch("/api/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
    setMembers((prev: Member[]) => prev.filter((m: Member) => m.id !== memberId));
  };

  const handleUpdateMember = async (memberId: number, updates: { age?: number | null; maxRating?: string }) => {
    await fetch("/api/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, ...updates }),
    });
    setMembers((prev: Member[]) =>
      prev.map((m: Member) =>
        m.id === memberId
          ? { ...m, age: updates.age !== undefined ? updates.age : m.age, max_rating: updates.maxRating !== undefined ? updates.maxRating : m.max_rating }
          : m
      )
    );
  };

  // ── Not signed in (also covers the brief session-check moment — same
  // branded screen either way, no bare "Loading..." flash) ──
  if (!isLoggedIn) {
    // A returning guest with valid saved state never sees sign-in/guest
    // buttons — they'd restore out from under a click anyway. Show a
    // neutral version of the same branded screen until that finishes
    // (bounded by the safety-net timeout above, so this never hangs).
    const stillRestoringGuest = hasPendingGuestRestore;
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col">
        <Header savedCount={savedKeys.size} onCountryChange={changePickerCountry} country={countryOverride} />
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="text-6xl mb-6">🍿</div>
          <h1 className="mb-3 text-4xl font-bold text-white">Find a movie for family night</h1>
          {stillRestoringGuest ? (
            <p className="text-gray-500 text-sm mb-8">Restoring your picks…</p>
          ) : (
            <>
              <p className="text-gray-400 text-lg mb-2 max-w-md">
                Pick {MIN_PICK_COUNT} movies you love for free AI recommendations and see where to watch in {WATCH_REGIONS[countryOverride]}.
              </p>
              <p className="text-gray-300 text-sm mb-8">
                Free to start — no account needed. <a href="/premium" className="text-purple-400 hover:text-purple-300">Premium</a> unlocks more.
              </p>
              {authError && (
                <div className="bg-red-950/40 border border-red-800/50 rounded-2xl px-4 py-3 mb-6 max-w-md">
                  <p className="text-red-300 text-sm">{authError}</p>
                </div>
              )}
              <button onClick={handleGuestStart} className="mb-3 rounded-full bg-purple-600 px-8 py-3 text-lg font-semibold text-white hover:bg-purple-500">
                Start as a guest
              </button>
              <button onClick={() => googleSignIn()} className="mb-6 rounded-full px-4 py-2 text-sm font-medium text-gray-300 hover:text-white">
                Sign in with Google
              </button>
              <ul aria-label="Example movie picks" className="mb-8 grid w-full max-w-md grid-cols-3 gap-3 text-left">
                {[
                  { title: "Toy Story", poster: "/uXDfjJbdP4ijW5hWSBrPrlKpxab.jpg", details: "G · 81 min", service: "Disney+" },
                  { title: "Luca", poster: "/jTswp6KyDYKtvC52GbHagrZbGvD.jpg", details: "PG · 95 min", service: "Disney+" },
                  { title: "Soul", poster: "/hm58Jw4Lw8OIeECIq5qyPYhAeRJ.jpg", details: "PG · 100 min", service: "Disney+" },
                ].map((movie) => (
                  <li key={movie.title} className="overflow-hidden rounded-xl border border-gray-700 bg-gray-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={posterUrl(movie.poster)} alt="" width={154} height={231} className="aspect-[2/3] w-full object-cover" />
                    <div className="p-2 text-xs text-gray-300">
                      <p className="font-semibold text-white">{movie.title}</p>
                      <p>{movie.details}</p>
                      <p>{movie.service}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    );
  }


  // ── Select member ──
  if (step === "select-member" && guestMode && !session?.user) {
    return <main className="mx-auto flex w-full max-w-md flex-col gap-5 px-5 py-10">
      <h1 className="text-2xl font-bold">Welcome back</h1>
      {hasLast && <a href="/?resume=1" className="rounded-xl bg-purple-700 p-4 text-center">Continue last results</a>}
      <a href="/saved-picks" className="text-purple-200 underline">Saved picks ({savedKeys.size})</a>
      <button className="rounded-xl bg-purple-800 py-3" onClick={()=>{handleGuestRatingSelect("PG");setStep("pick");}}>Whole Family · Find new picks</button>
    </main>;
  }
  if (step === "select-member") {
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col">
        <Header savedCount={savedKeys.size} hasLast={hasLast && guestMode}
          session={session}
          isPremium={status === "authenticated" && isPremium}
          onCountryChange={changePickerCountry} country={countryOverride}
          onSignIn={() => googleSignIn()}
          onSignOut={() => signOut()}
          onGuestReset={guestMode ? resetGuest : undefined}
          onSwitch={() => { setSelectedMember(null); setStep("select-member"); }}
          memberName={everyone ? "Everyone" : selectedMember?.name}
        />
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <h2 className="text-2xl font-bold text-white mb-2">Who&apos;s watching?</h2>
          <p className="mb-8 text-sm text-gray-300">
            {profileState === "ready" && members.length === 0
              ? "Create your first profile to set an age cap and save personalized picks."
              : "Pick your profile to get personalized picks"}
          </p>
          <div className="w-full max-w-lg">
            {profileActionError && <p role="alert" className="mb-4 text-center text-sm text-red-300">{profileActionError}</p>}
            <button type="button" onClick={handleEveryone} className="mb-4 w-full rounded-xl bg-purple-700 p-3 font-semibold" hidden={members.length>1 || profileState!=="ready"}>Whole Family · Start picking</button>
            {profileState === "loading" ? (
              <div role="status" className="grid grid-cols-3 gap-3 text-center text-gray-300">
                <span className="col-span-3">Loading profiles…</span>
                {[0, 1, 2].map((index) => <div key={index} className="h-28 animate-pulse rounded-2xl bg-gray-800" />)}
              </div>
            ) : profileState === "error" ? (
              <button className="text-purple-300 underline" onClick={() => { setProfileState("loading"); setProfileAttempt((n) => n + 1); }}>
                Couldn’t load profiles. Try again
              </button>
            ) : <MemberSelector
              members={members}
              selectedMember={selectedMember}
              onSelect={handleSelectMember}
              onAdd={handleAddMember}
              onDelete={handleDeleteMember}
              onUpdateMember={handleUpdateMember}
              viewingAll={everyone}
              onViewAll={handleEveryone}
              isPremium={isPremium}
              memberLimit={memberLimit}
              onUpgrade={() => setUpsellFeature(PROFILE_LIMIT_MESSAGE)}
            />}
            {profileState === "ready" && status === "authenticated" && members.length >= 2 && (
              isPremium ? (
                <Link
                  href="/swipe"
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl border border-purple-500/50 bg-purple-600/20 py-4 text-base font-bold text-white transition-colors hover:bg-purple-600/30"
                >
                  🗳️ Can&apos;t agree? Try Family Swipe
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setUpsellFeature("Family Swipe — everyone votes and we find the movie you all agree on")}
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-700 bg-gray-900/60 py-4 text-base font-bold text-gray-200 transition-colors hover:bg-gray-800/60"
                >
                  🗳️ Can&apos;t agree? Try Family Swipe <span className="text-xs text-purple-300">Premium</span>
                </button>
              )
            )}
            {upsellFeature && <PremiumModal feature={upsellFeature} featureTitle={upsellFeature === PROFILE_LIMIT_MESSAGE ? "You’ve reached 2 profiles" : undefined} onClose={() => setUpsellFeature(null)} />}
          </div>
        </div>
      </div>
    );
  }

  // ── Saved genres ──
  if (step === "saved-genres") {
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col">
        <Header savedCount={savedKeys.size} hasLast={hasLast && guestMode}
          session={session}
          isPremium={status === "authenticated" && isPremium}
          onCountryChange={changePickerCountry} country={countryOverride}
          onSignIn={() => googleSignIn()}
          onSignOut={() => signOut()}
          onGuestReset={guestMode ? resetGuest : undefined}
          onSwitch={() => { setSelectedMember(null); setStep("select-member"); }}
          memberName={everyone ? "Everyone" : selectedMember?.name}
        />
        <div className="flex-1 px-4 pt-8 pb-8 max-w-lg mx-auto w-full">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-white mb-2">Welcome back!</h1>
            <p className="text-gray-500 text-sm">Continue where you left off or start fresh</p>
          </div>

          <div className="mb-6 text-center">
            <button
              onClick={() => { setStep("pick"); setActiveGenre(null); setActiveCategory("for-you"); loadGrid(); }}
              className="rounded-full bg-purple-600 px-8 py-3 font-semibold text-white hover:bg-purple-500"
            >
              New Picks
            </button>
          </div>

          <details className="rounded-2xl border border-gray-700 bg-gray-900 p-4">
            <summary className="cursor-pointer font-semibold text-white">Saved sessions ({savedCategories.length})</summary>
            {archivedSession && <p role="status" className="mt-3 text-sm text-gray-200">
              Session archived. <button disabled={archivePending} className="text-purple-300 underline" onClick={() => updateSavedSession(archivedSession, false)}>Undo</button>
            </p>}
            {archiveError && <p role="alert" className="mt-3 text-sm text-red-300">{archiveError}</p>}
            <ul className="mt-3 space-y-3">
              {savedCategories.map((cat) => {
                const label = genreLabel(cat.category, cat.content_type);
                const type = cat.content_type === "show" ? "show" : "movie";
                const date = cat.updated_at ? new Date(cat.updated_at.replace(" ", "T") + "Z") : null;
                return (
                  <li key={`${cat.content_type}-${cat.category}`} className="flex items-center justify-between gap-3 border-t border-gray-700 pt-3">
                    <button onClick={() => loadSavedGenre(cat.category, cat.content_type)} className="min-w-0 text-left">
                      <span className="block font-medium text-white">{label}</span>
                      <span className="block text-sm text-gray-300">
                        {cat.count} {type}{cat.count === 1 ? "" : "s"} rated
                        {date && Number.isFinite(date.getTime()) ? ` · ${date.toLocaleDateString()}` : ""}
                      </span>
                    </button>
                    <button onClick={() => updateSavedSession(cat, true)} disabled={archivePending} aria-label={`Archive ${label} ${type} session`} className="text-sm text-purple-300 underline">
                      Archive
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        </div>
      </div>
    );
  }

  // Who is watching decides whether ads may be shown (never on a child's own profile).
  const adAudience: "adult" | "family" | null = everyone
    ? "family"
    : selectedMember
      ? (adsAllowedFor({ age: selectedMember.age, maxRating: selectedMember.max_rating || defaultMaxRatingForAge(selectedMember.age) }) ? "adult" : null)
      : guestMaxRating === "ALL" ? "adult" : guestMaxRating === "PG" ? "family" : null;
  const rewardMemberId = everyone ? null : selectedMember?.id ?? null;

  const rewardOfferNode = (
    <>
      {pickerOffer && !hasFeature(pickerOffer.id) && (
        <RewardedOffer
          title={`Unlock ${pickerOffer.label}`}
          description={pickerOffer.description}
          feature={pickerOffer.id}
          memberId={rewardMemberId}
          audience={adAudience ?? "adult"}
          canWatch={adAudience !== null}
          onUnlocked={(unlocked) => {
            const feature = pickerOffer;
            setDailyUnlocked(new Set(unlocked));
            setPickerOffer(null);
            if (step !== "pick") setStep("pick");
            setPickerTool(feature);
          }}
          onClose={() => setPickerOffer(null)}
        />
      )}
      {sessionOfferOpen && (
        <RewardedOffer
          title="Unlock 1 more saved session"
          description="Keep one more saved session for this profile today."
          feature="session"
          memberId={rewardMemberId}
          audience={adAudience ?? "adult"}
          canWatch={adAudience !== null}
          watchLabel="▶ Watch an ad for 1 more session"
          onUnlocked={(unlocked) => {
            setDailyUnlocked(new Set(unlocked));
            setSessionOfferOpen(false);
            setCategoryLimitOpen(false);
          }}
          onClose={() => setSessionOfferOpen(false)}
        />
      )}
    </>
  );

  // ── Pick 3 ──
  if (step === "pick") {
    const count = selectedIds.size;
    const availableServices = providersForRegion(countryOverride);
    const serviceNames = availableServices.filter((service) => preferredProviders.includes(service.id)).map((service) => service.name);
    const platformName = availableServices.find((service) => service.id === discoverFilters.providerId)?.name
      || discoverFilters.providerName;
    const label = contentType === "show" ? "shows" : "movies";
    const displayedGridMovies = searchMode === "person" ? personMovies : searchMode === "search" ? searchResults : gridMovies;
    const gridIsLoading = searchMode === "person" ? personLoading : searchMode === "search" ? searchLoading : loadingGrid;

    const MOVIE_GENRE_FILTERS: { id: number; label: string }[] = [
      { id: 28, label: "Action" },
      { id: 35, label: "Comedy" },
      { id: 18, label: "Drama" },
      { id: 27, label: "Horror" },
      { id: 878, label: "Sci-Fi" },
      { id: 10749, label: "Romance" },
      { id: 53, label: "Thriller" },
      { id: 16, label: "Animation" },
      { id: 14, label: "Fantasy" },
      { id: 99, label: "Documentary" },
      { id: 10751, label: "Family" },
      { id: 9648, label: "Mystery" },
    ];

    const SHOW_GENRE_FILTERS: { id: number; label: string }[] = [
      { id: 10759, label: "Action & Adventure" },
      { id: 35, label: "Comedy" },
      { id: 18, label: "Drama" },
      { id: 80, label: "Crime" },
      { id: 10765, label: "Sci-Fi & Fantasy" },
      { id: 9648, label: "Mystery" },
      { id: 16, label: "Animation" },
      { id: 10751, label: "Family" },
      { id: 99, label: "Documentary" },
      { id: 10764, label: "Reality" },
    ];

    const GENRE_FILTERS = contentType === "show" ? SHOW_GENRE_FILTERS : MOVIE_GENRE_FILTERS;

    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col">
        <Header savedCount={savedKeys.size} hasLast={hasLast && guestMode}
          session={session}
          isPremium={status === "authenticated" && isPremium}
          onCountryChange={changePickerCountry} country={countryOverride}
          onSignIn={() => googleSignIn()}
          onSignOut={() => signOut()}
          onGuestReset={guestMode ? resetGuest : undefined}
          onSwitch={() => { setSelectedMember(null); setStep("select-member"); }}
          memberName={everyone ? "Everyone" : selectedMember?.name}
        />

        <div className="mx-auto w-full min-w-0 max-w-4xl flex-1 px-4 pb-8 pt-4">
          {/* Home / Pick on wider screens (phones use the bottom tab bar) */}
          <div className="mb-5 hidden justify-center sm:flex">
            <div role="tablist" aria-label="View" className="inline-flex rounded-full border border-gray-800 bg-gray-900/80 p-1">
              {(["home", "pick"] as const).map((view) => (
                <button key={view} type="button" role="tab" aria-selected={pickView === view}
                  onClick={view === "home" ? showHomeView : showPickView}
                  className={`min-h-10 rounded-full px-6 text-sm font-semibold transition ${pickView === view ? "bg-purple-600 text-white" : "text-gray-300 hover:text-white"}`}>
                  {view === "home" ? "Home" : `Pick ${MIN_PICK_COUNT}`}
                </button>
              ))}
            </div>
          </div>

          {/* Who's watching — guests only, inline at the top, mandatory before results.
              Collapses to a one-line summary once confirmed, so it doesn't keep
              eating ~140px of above-the-fold space on every return visit. */}
          {guestMode && !selectedMember && (pickView === "pick" || (guestRatingTouched && !guestRatingExpanded)) && (
            guestRatingTouched && !guestRatingExpanded ? (
              <button
                onClick={() => { setGuestRatingExpanded(true); setPickView("pick"); }}
                className="w-full flex items-center justify-center gap-2 text-sm text-gray-400 hover:text-white bg-gray-900/40 hover:bg-gray-800/60 border border-gray-800/50 rounded-full py-2 mb-3 transition-all"
              >
                {GUEST_RATING_TIERS.find((t) => t.value === guestMaxRating)?.icon} Watching as{" "}
                <span className="text-white font-medium">{GUEST_RATING_TIERS.find((t) => t.value === guestMaxRating)?.label}</span>
                <span className="text-purple-400">· Change</span>
              </button>
            ) : (
              <div className="mb-4 bg-gray-900/60 border border-gray-800/50 rounded-2xl px-3 py-3">
                <p className="text-gray-400 text-sm font-medium mb-2 text-center">
                  Who&apos;s watching? <span className="text-gray-500">(keeps picks age-appropriate)</span>
                </p>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {GUEST_RATING_TIERS.map((tier) => (
                    <button
                      key={tier.value}
                      onClick={() => handleGuestRatingSelect(tier.value)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition-all ${
                        guestRatingTouched && guestMaxRating === tier.value
                          ? "bg-purple-600 text-white"
                          : "bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700"
                      }`}
                    >
                      <span>{tier.icon}</span> {tier.label}
                    </button>
                  ))}
                </div>
                {!guestRatingTouched && (
                  <p className="text-amber-400/80 text-xs text-center mt-2">Tap one to confirm — required before you get results</p>
                )}
              </div>
            )
          )}

          {pickView === "home" ? (
          <HomeDiscover
            maxRating={everyone ? "PG" : selectedMember ? (selectedMember.max_rating || defaultMaxRatingForAge(selectedMember.age) || "PG") : (guestRatingTouched ? guestMaxRating : "PG")}
            seed={(() => {
              const key = Object.keys(savedTitles).find((k) => savedKeys.has(k)) ?? [...savedKeys][0] ?? "";
              const [kind, id] = key.split("-");
              return (kind === "movie" || kind === "show") && Number(id) > 0 ? { kind, id: Number(id), title: savedTitles[key] ?? "" } : null;
            })()}
            savedKeys={savedKeys}
            onSave={(pick) => void savePick(pick)}
            onPick={showPickView}
            pickArrow="→"
          />
          ) : (
          <>
          {/* Pick 3 — like the app */}
          <div id="picker-start" className="mb-4 flex scroll-mt-24 items-center gap-4 rounded-3xl border-2 border-purple-600/70 bg-gradient-to-br from-purple-950/80 to-gray-950 px-4 py-4 shadow-lg shadow-purple-900/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/popcorn-clapperboard.png" alt="" width={40} height={60} className="h-[60px] w-10 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-white sm:text-2xl">Pick {MIN_PICK_COUNT} {label} you love</h2>
              <p className="mt-0.5 text-sm text-gray-300">Tap the posters below. We&apos;ll find what to watch next.</p>
              <div aria-hidden="true" className="mt-2 flex gap-1.5">
                {Array.from({ length: MIN_PICK_COUNT }, (_, i) => (
                  <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < count ? "bg-purple-400" : "bg-gray-600"}`} />
                ))}
              </div>
            </div>
          </div>

          {/* Movies vs Shows */}
          <div className="mb-4 grid grid-cols-2 rounded-full border border-gray-800 bg-gray-900/80 p-1">
            {(["movie", "show"] as const).map((type) => (
              <button key={type} type="button" onClick={() => handleContentTypeChange(type)} aria-pressed={contentType === type}
                className={`min-h-10 rounded-full text-sm font-semibold transition ${contentType === type ? "bg-gray-700 text-white shadow" : "text-gray-300 hover:text-white"}`}>
                {type === "movie" ? "Movies" : "Shows"}
              </button>
            ))}
          </div>

          {/* Genre filter chips */}
          {searchMode === "browse" && (
            <div className="flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-3 mb-1 scrollbar-hide">
              <button
                onClick={() => handleGenreChange(null)}
                className={`shrink-0 px-3.5 py-2 rounded-full text-sm font-medium transition-all ${
                  !activeGenre
                    ? "bg-purple-600 text-white"
                    : "bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700"
                }`}
              >
                All
              </button>
              {GENRE_FILTERS.map((g) => (
                <button
                  key={g.id}
                  onClick={() => handleGenreChange(activeGenre === String(g.id) ? null : String(g.id))}
                  className={`shrink-0 px-3.5 py-2 rounded-full text-sm font-medium transition-all ${
                    activeGenre === String(g.id)
                      ? "bg-purple-600 text-white"
                      : "bg-gray-800 text-gray-300 hover:text-white hover:bg-gray-700"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowProvidersPanel(true)}
            className="mb-3 flex w-full min-h-12 items-center gap-3 rounded-2xl border border-gray-800 bg-gray-900/80 px-4 text-left text-sm text-gray-100 hover:bg-gray-800/80"
          >
            <span aria-hidden="true" className="text-lg">📺</span>
            <span className="min-w-0 flex-1 truncate">
              {contentType === "movie" && discoverFilters.providerId
                ? `Only on ${platformName || "the selected platform"}`
                : serviceNames.length ? serviceNames.join(", ") : "Your streaming services"}
            </span>
            <span className="shrink-0 font-semibold text-purple-300">{serviceNames.length || discoverFilters.providerId ? "Change" : "Add"}</span>
          </button>

          <button type="button" onClick={() => setShowMoodPanel(true)}
            className="mb-3 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-purple-300 hover:text-purple-200">
            <span aria-hidden="true">✨</span> Describe a mood instead
          </button>

          {/* Search */}
          <div className="relative mb-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchMode(e.target.value.trim().length >= 2 ? "search" : "browse");
              }}
              placeholder={`Search ${label} or people...`}
              className="w-full bg-gray-800/60 border border-gray-700/50 rounded-full pl-10 pr-4 py-2.5 text-base text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
            />
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500">🔍</span>
          </div>

          {contentType === "movie" && (status === "unauthenticated" || (status === "authenticated" && billingIdentity && billingIdentity === session?.user?.id)) && (
            <div role="group" aria-label="Premium movie filters" className="relative mb-3 flex w-full min-w-0 flex-nowrap gap-1.5 overflow-x-auto overscroll-x-contain pb-1">
              {PICKER_PREMIUM_FEATURES.map((feature) => (
                <button
                  key={feature.id}
                  type="button"
                  aria-label={hasFeature(feature.id) ? feature.label : `${feature.label} · locked`}
                  onClick={() => {
                    if (!hasFeature(feature.id)) {
                      setPickerOffer(feature);
                    } else {
                      setPickerTool(feature);
                    }
                  }}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-purple-700/70 px-3 text-xs font-medium text-purple-100 hover:bg-purple-900/50"
                >
                  {!hasFeature(feature.id) && <span aria-hidden="true">🔒</span>}
                  {feature.label}
                </button>
              ))}
            </div>
          )}

          {/* Person filmography mode header */}
          {searchMode === "person" && activePerson && (
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-white font-semibold text-sm">🎬 {activePerson.name}</span>
              <button onClick={handleBackToDiscovery} className="text-purple-400 hover:text-purple-300 text-xs font-medium">
                ← Back to search
              </button>
            </div>
          )}

          {gridIsLoading ? (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {Array.from({ length: 15 }).map((_, i) => (
                <div key={i} className="w-full aspect-[2/3] rounded-xl bg-gray-800/60 animate-pulse" style={{ animationDelay: `${(i % 5) * 80}ms` }} />
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {displayedGridMovies.map((movie: Movie) => {
                  const isSelected = selectedIds.has(movie.id);
                  const isFull = count >= MAX_PICK_COUNT && !isSelected;
                  return (
                    <div
                      key={movie.id}
                      role="button"
                      tabIndex={isFull ? -1 : 0}
                      onClick={() => !isFull && toggleMovie(movie.id)}
                      onKeyDown={(e) => {
                        if (!isFull && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          toggleMovie(movie.id);
                        }
                      }}
                      aria-disabled={isFull}
                      aria-pressed={isSelected}
                      className={`relative group rounded-xl overflow-hidden transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? "ring-3 ring-amber-400 scale-[1.03] shadow-lg shadow-amber-400/20"
                          : isFull
                            ? "opacity-40 cursor-not-allowed"
                            : "hover:scale-[1.03] hover:shadow-lg"
                      }`}
                    >
                      {movie.poster_path ? (
                        <img
                          src={posterUrl(movie.poster_path, "w342")}
                          alt={movie.title}
                          className="w-full aspect-[2/3] object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full aspect-[2/3] bg-gray-800 flex items-center justify-center text-gray-600 text-xs p-2 text-center">
                          {movie.title}
                        </div>
                      )}

                      {isSelected && (
                        <>
                          <div className="absolute inset-0 bg-amber-400/10" />
                          <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-amber-400 flex items-center justify-center shadow-lg">
                            <svg className="w-4 h-4 text-gray-900" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                        </>
                      )}

                      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-2 pt-8">
                        <p className="text-white text-xs font-medium leading-tight line-clamp-2">
                          {movie.title}
                        </p>
                        <p className="text-gray-400 text-[10px]">
                          {movie.release_date?.slice(0, 4)}
                        </p>
                      </div>

                      <div className="absolute top-1.5 left-1.5">
                        <span className="text-[10px] font-bold bg-black/70 text-amber-400 px-1.5 py-0.5 rounded">
                          {movie.vote_average > 0 ? movie.vote_average.toFixed(1) : "Not rated"}
                        </span>
                        {movie.credit && <span className="text-xs text-gray-300">{movie.credit}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {displayedGridMovies.length === 0 && searchMode === "browse" && (
                <div className="text-center text-gray-500 py-12">
                  {gridExhausted ? (
                    <p>No {label} in this genre at that rating.</p>
                  ) : (
                    <>
                      <p className="mb-3">No {label} on this page yet.</p>
                      <button
                        onClick={handleShowMore}
                        disabled={loadingMore}
                        className="bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white font-medium px-6 py-2.5 rounded-full text-sm transition-all disabled:opacity-50"
                      >
                        {loadingMore ? "Loading..." : "Try Loading More"}
                      </button>
                    </>
                  )}
                </div>
              )}

              {displayedGridMovies.length === 0 && searchMode === "search" && searchQuery.trim().length >= 2 && (
                <div className="text-center text-gray-500 py-12">
                  No {label} found for &quot;{searchQuery}&quot;.
                </div>
              )}

              {displayedGridMovies.length === 0 && searchMode === "person" && (
                <div className="text-center text-gray-500 py-12">
                  No {label} found for {activePerson?.name}.
                </div>
              )}

          {/* Person results (only while searching, movies only) */}
          {searchMode === "search" && personResults.length > 0 && (
            <div className="flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-3 mb-1 scrollbar-hide">
              {personResults.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSelectPerson(p)}
                  className="shrink-0 flex items-center gap-2 bg-gray-800/60 hover:bg-gray-700 border border-gray-700/50 rounded-full pl-1.5 pr-3 py-1.5 transition-all"
                >
                  {p.profile_path ? (
                    <img src={posterUrl(p.profile_path, "w92")} alt="" className="w-7 h-7 rounded-full object-cover" />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-xs">🎭</span>
                  )}
                  <span className="text-xs text-gray-200 font-medium">{p.name}</span>
                  <span className="text-xs text-gray-300">{p.known_for_department === "Directing" ? "Director" : "Actor"}</span>
                  {!isPremium && <span className="text-xs text-purple-300">Premium</span>}
                </button>
              ))}
            </div>
          )}

              {/* Show More button (browse mode only) */}
              {searchMode === "browse" && displayedGridMovies.length > 0 && (
              <div className="mt-6 text-center">
                {gridExhausted || showMoreCount >= MAX_SHOW_MORE_PAGES ? (
                  <p className="text-gray-600 text-sm">
                    That&apos;s everything{activeGenre ? ` in ${GENRE_FILTERS.find((g) => String(g.id) === activeGenre)?.label || "this genre"}` : ""}.
                  </p>
                ) : (
                  <button
                    onClick={handleShowMore}
                    disabled={loadingMore}
                    className="bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white font-medium px-6 py-2.5 rounded-full text-sm transition-all disabled:opacity-50"
                  >
                    {loadingMore ? "Loading..." : `Show More ${contentType === "show" ? "Shows" : "Movies"}`}
                  </button>
                )}
              </div>
              )}
            </>
          )}
          </>
          )}
        </div>

        <DataAttribution className="px-4 pb-6" />

        <div className={`sticky bottom-0 z-50 w-full min-w-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${pickView === "pick"
          ? "border-t border-gray-800/50 bg-[#0a0a1a]/95 backdrop-blur-md before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-8 before:bg-gradient-to-t before:from-[#0a0a1a] before:to-transparent"
          : "pointer-events-none sm:hidden"}`}>
          {pickView === "pick" && (<>
          {error && <p role="alert" className="mx-auto mb-2 max-w-4xl text-sm text-red-300">{error}</p>}
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-3">
              <div data-testid="picker-progress-dots" aria-hidden="true" className="flex gap-1.5">
                {Array.from({ length: MIN_PICK_COUNT }, (_, i) => i).map((i) => (
                  <div
                    key={i}
                    className={`w-2.5 h-2.5 rounded-full transition-all ${
                      i < count ? "bg-amber-400 scale-110" : "bg-gray-700"
                    }`}
                  />
                ))}
              </div>
              <span className="text-gray-300 text-sm sm:text-base">
                {count <= MIN_PICK_COUNT ? `${count} of ${MIN_PICK_COUNT} picks` : `${count} picks`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleGetRecommendations()}
              disabled={count < MIN_PICK_COUNT}
              className={`px-3 py-2.5 rounded-full font-semibold text-sm transition-all shrink-0 sm:px-6 sm:text-base ${
                count >= MIN_PICK_COUNT
                  ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:from-purple-500 hover:to-pink-500 shadow-lg shadow-purple-500/25"
                  : "border border-amber-400/60 bg-amber-400/10 text-amber-200 cursor-default"
              }`}
            >
              {count >= MIN_PICK_COUNT
                ? `Find My ${contentType === "show" ? "Shows" : "Movies"}`
                : `Pick ${MIN_PICK_COUNT - count} more`}
            </button>
          </div>
          {count >= MIN_PICK_COUNT && count < MAX_PICK_COUNT && (
            <p className="mx-auto mt-2 max-w-4xl text-xs text-gray-300">
              Add {count === MIN_PICK_COUNT ? "up to 2 more" : "1 more"} for better picks — optional
            </p>
          )}
          </>)}
          <div className={`pointer-events-auto sm:hidden ${pickView === "pick" ? "mt-3" : ""}`}>
            <AppTabBar active={pickView} onHome={showHomeView} onPick={showPickView}
              savedCount={savedKeys.size} isPremium={status === "authenticated" && isPremium} />
          </div>
        </div>

        {guestMode && !selectedMember && (
          <dialog ref={findMoviesAudienceDialog} aria-labelledby="find-movies-audience-title"
            className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-gray-700 bg-gray-900 p-5 text-white backdrop:bg-black/75">
            <h2 id="find-movies-audience-title" className="text-lg font-semibold">Who&apos;s watching?</h2>
            <p className="mt-1 text-sm text-gray-300">Choose an age rating to find picks for your group.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {GUEST_RATING_TIERS.map((tier) => (
                <button key={tier.value} type="button" className="min-h-12 rounded-xl border border-gray-700 bg-gray-800 p-2 text-left text-sm hover:border-purple-400" onClick={() => {
                  findMoviesAudienceDialog.current?.close();
                  handleGuestRatingSelect(tier.value, false);
                  void handleGetRecommendations(tier.value);
                }}>
                  {tier.icon} {tier.label}
                  <span className="block text-xs text-gray-300">{tier.desc}</span>
                </button>
              ))}
            </div>
            <button type="button" className="mt-3 min-h-9 px-2 text-sm text-gray-300 underline" onClick={() => findMoviesAudienceDialog.current?.close()}>Cancel</button>
          </dialog>
        )}

        {/* Mood panel */}
        {showMoodPanel && (
          <div
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm px-4 pb-4 sm:pb-0"
            onClick={(e) => { if (e.target === e.currentTarget) setShowMoodPanel(false); }}
          >
            <div className="bg-gray-900 border border-gray-700/50 rounded-3xl p-6 w-full max-w-md shadow-2xl">
              <div className="flex items-center justify-between mb-1">
                <h2 className="text-xl font-bold text-white">✨ What&apos;s the vibe?</h2>
                <button onClick={() => setShowMoodPanel(false)} className="text-gray-500 hover:text-gray-300 text-xl leading-none">&times;</button>
              </div>
              <p className="text-gray-500 text-sm mb-4">Describe a mood or pick one — we&apos;ll find {label} that match, no picks needed.</p>
              <div className="flex flex-wrap gap-2 mb-4">
                {MOOD_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    onClick={() => handleMoodSubmit(preset.value)}
                    disabled={moodLoading}
                    className="bg-gray-800 hover:bg-purple-600 text-gray-300 hover:text-white text-xs font-medium px-3 py-2 rounded-full transition-all disabled:opacity-50"
                  >
                    {preset.display}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={moodText}
                  onChange={(e) => setMoodText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleMoodSubmit(moodText); }}
                  placeholder="Or describe it yourself..."
                  disabled={moodLoading}
                  className="flex-1 bg-gray-800/60 border border-gray-700/50 rounded-full px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 disabled:opacity-50"
                />
                <button
                  onClick={() => handleMoodSubmit(moodText)}
                  disabled={moodLoading || !moodText.trim()}
                  className="bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold px-5 py-2.5 rounded-full text-sm disabled:opacity-40 transition-all"
                >
                  {moodLoading ? "..." : "Go"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Streaming services panel — set once, ranks "watchable tonight" picks first */}
        {showProvidersPanel && (
          <div
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm px-4 pb-4 sm:pb-0"
            onClick={(e) => { if (e.target === e.currentTarget) setShowProvidersPanel(false); }}
          >
            <div role="dialog" aria-modal="true" aria-labelledby="streaming-services-heading" className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-gray-700/50 bg-gray-900 p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="streaming-services-heading" className="text-xl font-bold text-white">Streaming services</h2>
                <button type="button" aria-label="Close" onClick={() => setShowProvidersPanel(false)} className="px-2 text-xl text-gray-300 hover:text-white">&times;</button>
              </div>
              <h3 className="text-sm font-semibold text-white">Your services</h3>
              <p className="mb-3 text-xs text-gray-300">Results start with only these services. You can widen the list anytime.</p>
              <div className="grid grid-cols-2 gap-2 mb-5">
                {providersForRegion(countryOverride).map((p) => {
                  const isSelected = preferredProviders.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        setPreferredProviders((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        )
                      }
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isSelected
                          ? "bg-purple-600 text-white ring-2 ring-purple-400"
                          : "bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700"
                      }`}
                    >
                      <span>{p.emoji}</span> {p.name}
                    </button>
                  );
                })}
              </div>
              {contentType === "movie" && (
                <div className="mb-4 border-t border-gray-700 pt-4">
                  <label className="block text-sm font-semibold text-white">
                    Only show movies on
                    <select
                      className="mt-2 block w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white"
                      value={discoverFilters.providerId || ""}
                      onChange={(event) => {
                        const selected = availableServices.find((service) => service.id === Number(event.target.value));
                        setDiscoverFilters((filters) => ({ ...filters, providerId: selected?.id, providerName: selected?.name }));
                      }}
                    >
                      <option value="">Any platform</option>
                      {availableServices.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                    </select>
                  </label>
                  {discoverFilters.providerId && (
                    <button type="button" onClick={() => {
                      handleSavePreferredProviders(preferredProviders);
                      void handleApplyDiscoverFilters();
                    }} className="mt-3 text-sm font-semibold text-purple-200 underline">Show matching movies</button>
                  )}
                </div>
              )}
              <button
                onClick={() => handleSavePreferredProviders(preferredProviders)}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold py-2.5 rounded-full text-sm transition-all"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {rewardOfferNode}
        {pickerTool && hasFeature(pickerTool.id) && (
          <dialog ref={pickerToolDialog} onClose={() => setPickerTool(null)} aria-labelledby="picker-tool-title"
            className="fixed inset-x-0 bottom-0 top-auto mx-auto w-[calc(100%-2rem)] max-h-[80dvh] max-w-sm overflow-y-auto rounded-2xl border border-gray-700 bg-gray-900 p-5 text-white backdrop:bg-black/75 sm:inset-y-0 sm:m-auto">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="picker-tool-title" className="text-lg font-semibold">{pickerTool.label}</h2>
              <button type="button" aria-label="Close" className="min-h-8 px-2 text-gray-300" onClick={() => pickerToolDialog.current?.close()}>×</button>
            </div>
            {pickerTool.id === "person" && (
              <PersonSearch inlineOptions onSelect={(person) => {
                pickerToolDialog.current?.close();
                void handleSelectPerson(person);
              }} onClear={() => {}} />
            )}
            {(pickerTool.id === "language" || pickerTool.id === "runtime") && (
              <>
                <InlineFilters
                  filters={discoverFilters}
                  onChange={setDiscoverFilters}
                  onClear={() => setDiscoverFilters((filters) => pickerTool.id === "language"
                    ? { ...filters, language: undefined, languageName: undefined, originCountry: undefined }
                    : { ...filters, maxRuntime: undefined })}
                  fields={[pickerTool.id]}
                  inlineOptions
                />
                {pickerTool.id === "language" && !discoverFilters.language && !discoverFilters.originCountry && (
                  <button type="button" className="mb-3 text-xs text-purple-200 underline" onClick={() =>
                    setDiscoverFilters((filters) => ({ ...filters, language: "en", languageName: "English" }))
                  }>Choose English-language movies</button>
                )}
              </>
            )}
            {pickerTool.id === "rating" && discoverFilters.minRating && (
              <button type="button" className="mr-3 text-sm text-purple-200 underline" onClick={() => {
                setDiscoverFilters((filters) => ({ ...filters, minRating: undefined }));
                pickerToolDialog.current?.close();
              }}>Clear rating filter</button>
            )}
            {(pickerTool.id === "language" || pickerTool.id === "runtime" || pickerTool.id === "rating") && (
              <button type="button" className="rounded-lg bg-purple-700 px-4 py-2 text-sm font-semibold hover:bg-purple-600 disabled:opacity-50"
                disabled={pickerTool.id !== "rating" && !hasActiveDiscoverFilter}
                onClick={() => {
                  const filters = pickerTool.id === "rating" ? { ...discoverFilters, minRating: 8 } : discoverFilters;
                  pickerToolDialog.current?.close();
                  void handleApplyDiscoverFilters(filters);
                }}>{pickerTool.id === "rating" ? "Show movies rated 8+" : "Show matching movies"}</button>
            )}
          </dialog>
        )}
        {categoryLimitOpen && selectedMember && (
          <div className="fixed inset-0 z-[210] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setCategoryLimitOpen(false)} />
            <div role="dialog" aria-modal="true" aria-labelledby="category-limit-title" className="relative w-full max-w-sm rounded-3xl border border-gray-700/50 bg-gray-900 p-6 text-center shadow-2xl">
              <button aria-label="Close" onClick={() => setCategoryLimitOpen(false)} className="absolute right-4 top-4 text-xl text-gray-500 hover:text-white">&times;</button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/popcorn--king.png" alt="" className="mx-auto mb-3 h-20 w-20 object-contain" />
              <h2 id="category-limit-title" className="text-xl font-bold text-white">{selectedMember.name} has {savedCategories.length} saved sessions</h2>
              <p className="mt-1 text-sm text-gray-300">
                {dailyUnlocked.has("session")
                  ? `You’ve used today’s extra session. Get Premium for unlimited, or archive one you don’t need. You can watch an ad again tomorrow.`
                  : adAudience !== null && REWARDED_ADS_ENABLED
                    ? `Free profiles keep ${FREE_CATEGORY_LIMIT} saved sessions. Watch an ad for one more today, get Premium for unlimited, or archive one you don’t need.`
                    : `Free profiles keep ${FREE_CATEGORY_LIMIT} saved sessions. Get Premium for unlimited, or archive one you don’t need.`}
              </p>
              {adAudience !== null && REWARDED_ADS_ENABLED && !dailyUnlocked.has("session") && (
                <button type="button" onClick={() => setSessionOfferOpen(true)}
                  className="mt-4 block w-full rounded-2xl bg-amber-400 py-3 font-bold text-gray-950 hover:bg-amber-300">
                  ▶ Watch an ad for 1 more session
                </button>
              )}
              <Link href="/premium" className="mt-3 block w-full rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 py-3 font-bold text-white hover:from-purple-500 hover:to-pink-500">
                See Premium · unlimited, no ads
              </Link>
              <p className="mb-2 mt-5 text-left text-xs font-semibold uppercase tracking-wide text-gray-400">Or archive one</p>
              <ul className="space-y-2 text-left">
                {savedCategories.map((entry) => (
                  <li key={`${entry.content_type}-${entry.category}`} className="flex items-center justify-between gap-2 rounded-xl bg-gray-800/70 px-3 py-2">
                    <span className="min-w-0 truncate text-sm font-medium text-white">
                      {entry.category === "mood" ? "Mood" : entry.category === "filtered" ? "Filtered picks" : entry.category === "for-you" ? "All genres" : genreLabel(entry.category, entry.content_type)}
                      {" · "}{entry.content_type === "show" ? "Shows" : "Movies"}
                    </span>
                    <button type="button" disabled={archivePending}
                      onClick={async () => { if (await updateSavedSession(entry, true)) setCategoryLimitOpen(false); }}
                      className="shrink-0 rounded-full border border-gray-600 px-3 py-1 text-xs text-gray-200 hover:bg-gray-700 disabled:opacity-50">
                      Archive
                    </button>
                  </li>
                ))}
              </ul>
              {archiveError && <p role="alert" className="mt-2 text-sm text-red-300">{archiveError}</p>}
              <button onClick={() => setCategoryLimitOpen(false)} className="mt-4 w-full rounded-2xl bg-gray-800 py-2.5 text-sm text-gray-300 hover:bg-gray-700">Maybe later</button>
            </div>
          </div>
        )}
        {upsellFeature && <PremiumModal feature={upsellFeature} featureTitle={upsellFeature === PROFILE_LIMIT_MESSAGE ? "You’ve reached 2 profiles" : undefined} onClose={() => setUpsellFeature(null)} />}
      </div>
    );
  }

  // ── Loading ──
  if (step === "loading") {
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col items-center justify-center px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/popcorn-clapperboard.png" alt="" width={102} height={153} className="mb-6 h-[153px] w-[102px] animate-bounce" />
        <h2 className="text-xl font-bold text-white mb-2 text-center">
          Finding {selectedMember && !everyone ? `${selectedMember.name}’s` : "your"} perfect {contentType === "show" ? "shows" : "movies"}…
        </h2>
        <p className="text-gray-500 text-sm text-center max-w-sm">
          {recommendationRequest.current?.back === "saved-genres"
            ? "Opening this saved session…"
            : "Finding matches and checking ratings. This can take a few seconds."}
        </p>
        {recommendationStage !== null ? (
          <ol aria-label="Recommendation progress" className="mt-6 space-y-2 text-sm">
            {RECOMMENDATION_STEPS.map((label, index) => (
              <li key={label} aria-current={index === recommendationStage ? "step" : undefined}
                className={index === recommendationStage ? "font-semibold text-purple-200" : "text-gray-300"}>
                <span aria-hidden="true" className="mr-2">{index < recommendationStage ? "✓" : `${index + 1}.`}</span>
                {label}
              </li>
            ))}
          </ol>
        ) : <div role="progressbar" aria-label="Loading recommendations" className="mt-6 h-1 w-24 animate-pulse rounded bg-purple-500" />}
        <p className="sr-only" role="status">{recommendationStage !== null ? RECOMMENDATION_STEPS[recommendationStage] : "Loading recommendations"}</p>
        <button className="mt-8 rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800" onClick={() => {
          const request = recommendationRequest.current;
          request?.controller.abort();
          recommendationRequest.current = null;
          setMoodLoading(false);
          setStep(request?.back ?? "pick");
        }}>
          Cancel and go back
        </button>
      </div>
    );
  }

  // ── Results ──
  if (step === "results") {
    const label = contentType === "show" ? "shows" : "movies";
    const region = countryOverride;
    const services = providersForRegion(region).filter(p=>preferredProviders.includes(p.id));
    const restrict = onlyMine && services.length>0 && !discoverFilters.providerId;
    // Previews restored from an earlier search must have been fetched under an age cap at least as strict as today's.
    const previewCap = (seededContext?.maxRating ?? null) as MaxRating | null;
    const currentCap = (selectedMember ? previewCap : guestMaxRating) as MaxRating | null;
    const previewsFitAudience = allowedCertifications(previewCap).every((c) => allowedCertifications(currentCap).includes(c));
    const allCandidates = recommendations.filter(m=>passesDecade(m,minDecade)).map(movie=>{
      const card=summary({id:movie.id,title:movie.title,kind:contentType});
      const providers=card?.providers ?? (providersMatchRegion(movie.providers, region) ? movie.providers : undefined);
      return {...movie, runtime:card?.runtime || movie.runtime, providers};
    });
    const candidates = allCandidates.filter(m=>!m.wideOnly);
    const visible = restrict ? candidates.flatMap(movie=>{
      const flatrate=movie.providers?.flatrate?.filter(p=>services.some(s=>matchesProvider(p,s.id)));
      return flatrate?.length ? [{...movie,providers:{link:movie.providers?.link,flatrate}}] : [];
    }) : candidates;
    const displayedRecommendations = sortForDisplay(visible,preferredProviders);
    if (!restrict) {
      const others=allCandidates.filter(m=>m.wideOnly);
      others.forEach((movie,i)=>displayedRecommendations.splice(2+i*4,0,movie));
      if (others.length) displayedRecommendations.splice(seededContext?.limit ?? 20);
    }
    const showFreeOffers = status === "unauthenticated" || (status === "authenticated" && Boolean(billingIdentity) && billingIdentity === session?.user?.id && !isPremium);
    const seeds = seedTitlesRef.current.slice(0, 3);
    const hiddenByDecade = recommendations.length > 0 && displayedRecommendations.length === 0;

    const resultService = seededContext?.providerId
      ? providersForRegion(seededContext.region).find((provider) => provider.id === seededContext.providerId)?.name
        ?? discoverFilters.providerName ?? "Selected streaming service"
      : activeCategory === "filtered" && discoverFilters.providerId
        ? discoverFilters.providerName || "Selected streaming service"
        : null;
    const resultGenre = seededContext?.genreId ? genreLabel(String(seededContext.genreId), contentType) : null;
    const audience = seededContext?.maxRating ?? selectedMember?.max_rating ?? guestMaxRating;
    const resultFilterLabels = [
      WATCH_REGIONS[region],
      audience && audience !== "ALL" ? `${audience} and under` : "All ratings",
      resultService ?? (services.length ? (restrict ? "" : "All services · preferred: ") + services.map(s=>s.name).join(", ") : "All services"),
      resultGenre ? `${resultGenre}${seededContext?.broadenedGenre ? " + other genres" : ""}` : null,
      activeCategory === "filtered" ? discoverFilters.languageName : null,
      activeCategory === "filtered" && discoverFilters.maxRuntime ? `Up to ${discoverFilters.maxRuntime} min` : null,
      activeCategory === "filtered" && discoverFilters.minRating ? `${discoverFilters.minRating}+ score` : null,
    ].filter((item): item is string => Boolean(item));

    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col">
        <Header savedCount={savedKeys.size}
          session={session}
          isPremium={status === "authenticated" && isPremium}
          onCountryChange={changePickerCountry} country={countryOverride}
          onSignIn={() => googleSignIn()}
          onSignOut={() => signOut()}
          onGuestReset={guestMode ? resetGuest : undefined}
          onSwitch={() => { setSelectedMember(null); setStep("select-member"); }}
          memberName={everyone ? "Everyone" : selectedMember?.name}
        />

        <div className="mx-auto w-full min-w-0 max-w-xl flex-1 px-4 pb-8 pt-4">
          <button
            type="button"
            onClick={() => {
              setError(null);
              if (window.history.state?.nextMoviePicker === "results") window.history.back();
              else {
                setStep("pick");
                if (gridMovies.length === 0) void loadGrid(1, false, activeGenre);
              }
            }}
            className="mb-3 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-purple-200 hover:border-purple-400 hover:text-white focus-visible:outline-2 focus-visible:outline-purple-400"
          >
            <span aria-hidden="true">←</span>
            Back to picker
          </button>
          {guestMode && <div className="mb-3 flex flex-wrap gap-3 text-sm text-purple-200">
            <span>{GUEST_RATING_TIERS.find(t=>t.value===guestMaxRating)?.label}</span>
            <a className="underline" href="/saved-picks">My saved picks ({savedKeys.size})</a>
            {selectedIds.size>=3 && activeCategory!=="mood" && activeCategory!=="filtered" && <button className="underline" onClick={()=>void handleGetRecommendations()}>Fresh picks from these favorites</button>}
          </div>}

          <div className="mb-3 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-bold leading-tight text-white sm:text-2xl">
                Top picks for {everyone ? "everyone" : selectedMember?.name ?? "you"}
              </h2>
              <p className="mt-1 text-sm text-gray-300">
                {activeCategory === "mood" && activeMood
                  ? `For the mood “${activeMood}”`
                  : seeds.length
                    ? `Because you liked ${new Intl.ListFormat("en", { type: "conjunction" }).format(seeds)}`
                    : `${displayedRecommendations.length} ${label} picked for you`}
                {activeCategory && activeCategory !== "for-you" && activeCategory !== "mood" && activeCategory !== "filtered"
                  ? ` · ${genreLabel(activeCategory, contentType)}` : ""}
              </p>
            </div>
            {displayedRecommendations.length > 0 && (
              <p className="shrink-0 text-[11px] text-gray-400">
                <span className="text-red-300">← Didn’t like</span><span aria-hidden="true"> · </span><span className="text-green-300">Liked →</span>
              </p>
            )}
          </div>

          <div className="mb-3 space-y-1 text-xs text-gray-300" aria-label="Active result filters">
            <p>Filters: {resultFilterLabels.join(" · ")}</p>
            {services.length>0 && !discoverFilters.providerId && <>
              <label className="flex items-center gap-2 py-2 text-sm text-white"><input type="checkbox" checked={onlyMine} onChange={e=>setOnlyMine(e.target.checked)} /> Only show my services</label>
              {restrict && visible.length<candidates.length && <p>{visible.length} of {candidates.length} on your services. <button className="text-purple-200 underline" onClick={()=>setOnlyMine(false)}>Show all {candidates.length}</button></p>}
            </>}
            {!seededContext && candidates.length<20 && !minDecade && <p>{candidates.length} matches in this session. Try a different mood or loosen your filters for more.</p>}
            {seededContext && seededContext.returnedCount < seededContext.limit && (
              <p role="status">Only {seededContext.returnedCount} released movies with watch listings matched these filters after broadening.{resultService ? " Try Any platform for more." : ""}</p>
            )}
            {seededContext?.broadenedGenre && <p>Included other genres to find more matches.</p>}
            {Boolean(seededContext?.reusedCount) && <p>Included {seededContext?.reusedCount} previously shown picks after finding new matches.</p>}
          </div>

          {showFreeOffers && contentType === "movie" && displayedRecommendations.length > 0 && (
            <div aria-label="Premium refinement options" className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-sm text-gray-300">Refine</span>
              {REFINEMENTS.map(({ label, detail, id }) => (
                <button key={id} type="button" aria-label={`${label} · Premium`} onClick={() => openResultsOffer({ placement: "refine_bar", id, detail })} className="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-purple-700/70 px-2 py-1 text-[11px] text-purple-200 hover:bg-purple-900/50 sm:px-3 sm:text-xs">
                  <span aria-hidden="true">🔒 </span>{label}
                </button>
              ))}
            </div>
          )}

          {/* Decade filter */}
          <div className="mb-3 flex w-full min-w-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-1">
            <span className="text-gray-500 text-xs font-medium mr-1">Era</span>
            <button
              onClick={() => handleDecadeChange(null)}
              className={`min-h-8 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
                !minDecade
                  ? "bg-purple-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700"
              }`}
            >
              All
            </button>
            {DECADE_FILTERS.map((d) => (
              <button
                key={d.value}
                onClick={() => handleDecadeChange(d.value)}
                className={`min-h-8 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
                  minDecade === d.value
                    ? "bg-purple-600 text-white"
                    : "bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          {refining && (
            <div className="flex items-center justify-center gap-2 bg-purple-900/30 border border-purple-700/40 text-purple-300 text-sm font-medium rounded-full py-2 px-4 mb-4 mx-auto w-fit">
              <span className="animate-pulse">✨</span> Refining your picks based on what you liked...
            </div>
          )}

          {error && (
            <div className="text-red-400 text-center mb-6">{error}</div>
          )}

          <div className="space-y-4">
            {/* The top spot waits for the AI's best match while early picks are already showing. */}
            {aiPending && (
              <div aria-live="polite" className="rounded-2xl border-2 border-amber-400/70 bg-amber-400/5 p-2 shadow-lg shadow-amber-500/10">
                <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wide text-amber-300">⭐ Your next watch</p>
                <div className="flex min-h-[26rem] flex-col items-center justify-center gap-3 rounded-xl bg-gray-900/60 p-6 text-center">
                  <span aria-hidden="true" className="animate-pulse text-4xl">✨</span>
                  <p className="text-lg font-semibold text-white">Matching your taste…</p>
                  <p className="max-w-xs text-sm text-gray-300">Finding picks made for you from what you chose. The ones below are ready to browse.</p>
                </div>
              </div>
            )}
            {displayedRecommendations.map((movie: Movie, index: number) => { const i = index + (aiPending ? 1 : 0); return (
              <div key={movie.id} data-rec-id={movie.id} className={i === 0 ? "rounded-2xl border-2 border-amber-400/70 bg-amber-400/5 p-2 shadow-lg shadow-amber-500/10" : undefined}>
                {i === 0 && (
                  <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wide text-amber-300">⭐ Your next watch</p>
                )}
                {i === 1 && <h3 className="mb-3 mt-2 text-lg font-bold text-white">More picks for you</h3>}
                <SwipeableCard
                  onSwipeLeft={() => handleSwipe(movie, "left")}
                  onSwipeRight={() => handleSwipe(movie, "right")}
                  isSwiping={swipingId === movie.id}
                >
                  <ResultCard movie={movie} index={i} contentType={contentType} region={region} preferOriginalTitle={isPremium && contentType === "movie"} key={region} />
                </SwipeableCard>
                <div className="mt-2">
                  <p className="mb-1.5 text-sm font-semibold text-gray-200">Already watched it?</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { label: "Liked", icon: "👍", tone: "border-green-700/60 bg-green-900/25 text-green-300 hover:bg-green-900/50", act: () => handleSwipe(movie, "right") },
                      { label: "Didn’t like", icon: "👎", tone: "border-red-700/60 bg-red-900/25 text-red-300 hover:bg-red-900/50", act: () => handleAlreadyWatched(movie) },
                      { label: "Not interested", icon: "🚫", tone: "border-gray-700 bg-gray-800/60 text-gray-300 hover:bg-gray-800", act: () => handleLessLikeThis(movie) },
                    ] as const).map((choice) => (
                      <button key={choice.label} type="button" onClick={choice.act} disabled={swipingId !== null}
                        aria-label={`${choice.label}: ${movie.title}`}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-xs font-semibold transition-all disabled:opacity-50 ${choice.tone}`}>
                        <span aria-hidden="true" className="text-base">{choice.icon}</span>
                        <span className="whitespace-nowrap">{choice.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {(<div className="mt-2 flex justify-end">
                    <button type="button"
                      aria-label={savedKeys.has(`${contentType}-${movie.id}`) ? `Saved ${movie.title}` : `Save ${movie.title}`}
                      disabled={savedKeys.has(`${contentType}-${movie.id}`)}
                      onClick={() => void saveResult(movie)}
                      className="rounded-full border border-gray-700 px-3 py-1 text-sm text-purple-200 hover:bg-purple-900/50">
                      {savedKeys.has(`${contentType}-${movie.id}`) ? "♥ Saved" : "♡ Save"}
                    </button>
                    {savedKeys.has(`${contentType}-${movie.id}`) && <Link href="/saved-picks" className="ml-2 self-center text-sm text-purple-200 underline">View saved picks</Link>}
                  </div>
                )}
                {showFreeOffers && i === 9 && <ResultsPremiumCard seeds={seeds} />}
                {i === 3 && <AdSlot slot={ADSENSE_RESULTS_SLOT} hidden={isPremium || adAudience !== "adult"} className="mt-4" />}
              </div>
            ); })}
            {saveError && <p role="alert" className="text-sm text-red-300">{saveError}</p>}
          </div>

          {displayedRecommendations.length > 0 && (
            <>
              <div className="flex items-center justify-center mt-5">
                <button
                  onClick={handleUndo}
                  disabled={!lastSwipe}
                  className="rounded-full border border-gray-800 bg-gray-900 px-5 py-2.5 text-sm text-gray-300 transition-all hover:bg-gray-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                >
                  ↩ Undo last choice
                </button>
              </div>
            </>
          )}

          {displayedRecommendations.length === 0 && !error && (
            <div className="text-center py-12">
              {fetchingMore ? (
                <>
                  <div className="text-3xl mb-3 animate-bounce">🍿</div>
                  <p className="text-gray-400">Finding more {label} for you...</p>
                </>
              ) : restrict && candidates.length ? (
                <p>No confirmed matches on these services. Turn off “Only show my services” to widen your list.</p>
              ) : hiddenByDecade ? (
                <>
                  <p className="text-gray-400 mb-4">No {label} from that era in your current picks yet.</p>
                  {eraExhausted === minDecade ? (
                    <>
                      <button
                        disabled
                        className="bg-gray-800 text-gray-500 font-semibold px-8 py-3 rounded-full cursor-not-allowed"
                      >
                        No more {minDecade}s+ {label} {activeMood ? "for this mood" : "here"} — try All
                      </button>
                      <div className="mt-3">
                        <button
                          onClick={() => handleDecadeChange(null)}
                          className="text-purple-400 hover:text-purple-300 text-sm font-medium transition-colors"
                        >
                          Show All eras
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      onClick={() => fetchMoreRecs()}
                      className="bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold px-8 py-3 rounded-full hover:from-purple-500 hover:to-pink-500 transition shadow-lg shadow-purple-500/25"
                    >
                      Find More {minDecade ? `${minDecade}s+ ` : ""}{contentType === "show" ? "Shows" : "Movies"}
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={() => fetchMoreRecs()}
                  className="bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold px-8 py-3 rounded-full hover:from-purple-500 hover:to-pink-500 transition shadow-lg shadow-purple-500/25"
                >
                  Load More Recommendations
                </button>
              )}
            </div>
          )}

          {showFreeOffers && displayedRecommendations.length > 0 && (
            <>
              {previews.length>0 && seededContext?.region===region && previewsFitAudience && (restrict || !services.length) && extraPickCount > 0 && displayedRecommendations.length===20 && !minDecade && seeds.length > 0 && (
                <LockedExtraPicks previews={previews} seeds={seeds} onOpen={() => openResultsOffer({
                  placement: "extra_picks", detail: "Unlock up to 30 matches when your picks and filters support a longer list",
                })} />
              )}
              {status === "authenticated" && <Link href="/saved-picks" className="mt-5 inline-block text-sm text-purple-200 underline">View saved picks</Link>}
            </>
          )}

          <div className="mt-8 flex flex-col items-center gap-4">
            <button
              onClick={() => handleStartOver()}
              className="bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold px-8 py-3 rounded-full hover:from-purple-500 hover:to-pink-500 transition shadow-lg shadow-purple-500/25"
            >
              Pick Again
            </button>
            {session?.user && (
              <button
                onClick={handleBackToGenres}
                className="text-gray-400 hover:text-white text-sm transition"
              >
                Back to My Genres
              </button>
            )}
            {guestMode && !session?.user && (
              <button
                onClick={() => googleSignIn({redirectTo:"/saved-picks"})}
                className="text-gray-400 hover:text-white text-sm transition flex items-center gap-2"
              >
                <span>🔒</span> Sign in for free to keep saved picks across devices
              </button>
            )}
          </div>
        </div>
        <DataAttribution className="px-4 pb-8" />
        {showFreeOffers && resultsOffer && <ResultsUpgradeSheet offer={resultsOffer} onClose={() => setResultsOffer(null)} />}
        {rewardOfferNode}
        {toast && <a href="/saved-picks" role="status" className="fixed bottom-6 left-1/2 z-[220] w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-purple-800 px-5 py-3 text-white shadow-lg">{toast} · View saved picks</a>}
      </div>
    );
  }

  return null;
}

// ── Header ──

function Header({
  savedCount, hasLast,
  session,
  isPremium = false,
  onCountryChange,
  country,
  onSignIn,
  onSignOut,
  onSwitch,
  onGuestReset,
  memberName,
}: {
  savedCount?:number; hasLast?:boolean;
  session?: { user?: { name?: string | null; image?: string | null } } | null;
  isPremium?: boolean;
  onCountryChange?: (region: WatchRegion) => void;
  country?: WatchRegion;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onSwitch?: () => void;
  onGuestReset?: () => void;
  memberName?: string;
}) {
  const resetDialog = useRef<HTMLDialogElement>(null);
  return (
    <header className="flex items-center gap-2 border-b border-gray-800/50 px-4 py-2.5 sm:gap-3 sm:py-3">
      <div className="flex min-w-0 shrink-0 flex-col items-start">
        <Link href="/" className="text-lg font-bold sm:text-xl bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
          Next Movie
        </Link>
        {isPremium && (
          <Link href="/premium" aria-label="Premium active. View plan" className="text-xs font-medium leading-tight text-purple-200 hover:underline">
            Premium
          </Link>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <LanguageMenu />
        <CountrySwitch onChange={onCountryChange} region={country} isPremium={isPremium} compact />
      </div>
      <a href="/saved-picks" className="hidden shrink-0 text-xs font-semibold text-pink-200 sm:inline">♥ Saved ({savedCount ?? 0})</a>
      <Link href="/watch" className="hidden shrink-0 text-xs font-semibold text-purple-200 sm:inline">🔍 Where to watch</Link>
      {!session?.user && onSignIn && (
        <button onClick={onSignIn}
          className="hidden min-h-9 shrink-0 rounded-full bg-white/10 px-3.5 text-sm font-medium text-white transition hover:bg-white/20 sm:block">
          Sign in
        </button>
      )}
      {(hasLast || onGuestReset || memberName || session?.user || onSignIn) && (
        <details className="relative shrink-0">
          <summary aria-label="More options"
            className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20 [&::-webkit-details-marker]:hidden">
            {session?.user?.image
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={session.user.image} alt="" className="h-9 w-9 rounded-full" referrerPolicy="no-referrer" />
              : <span aria-hidden="true">⋯</span>}
          </summary>
          <div className="absolute right-0 z-[120] mt-2 w-56 overflow-hidden rounded-2xl border border-gray-700 bg-gray-900 py-1 text-sm shadow-xl shadow-black/50">
            {session?.user?.name && <p className="truncate border-b border-gray-800 px-4 py-2 text-xs text-gray-400">{session.user.name}</p>}
            {!session?.user && onSignIn && <button type="button" onClick={onSignIn} className="block w-full px-4 py-2.5 text-left font-semibold text-white hover:bg-gray-800 sm:hidden">Sign in</button>}
            {memberName && <button type="button" onClick={onSwitch} className="block w-full px-4 py-2.5 text-left text-white hover:bg-gray-800">{memberName} · Switch profile</button>}
            {hasLast && <a href="/?resume=1" className="block px-4 py-2.5 text-white hover:bg-gray-800">Last results</a>}
            <Link href="/premium" className="block px-4 py-2.5 text-white hover:bg-gray-800">{isPremium ? "Your plan" : "Premium"}</Link>
            {onGuestReset && <button type="button" onClick={() => resetDialog.current?.showModal()} className="block w-full px-4 py-2.5 text-left text-white hover:bg-gray-800">Reset guest session</button>}
            {session?.user && <button type="button" onClick={onSignOut} className="block w-full px-4 py-2.5 text-left text-gray-300 hover:bg-gray-800">Sign out</button>}
          </div>
        </details>
      )}
      {onGuestReset && (
        <dialog ref={resetDialog} aria-labelledby="reset-guest-title" aria-describedby="reset-guest-description" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-gray-700 bg-gray-900 p-6 text-white backdrop:bg-black/75">
          <h2 id="reset-guest-title" className="text-xl font-semibold">Reset guest session?</h2>
          <p id="reset-guest-description" className="mt-2 text-sm text-gray-300">This clears your recent results, picks, filters, services and audience setting. Saved movies stay on this device.</p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button autoFocus type="button" onClick={() => resetDialog.current?.close()} className="rounded-lg bg-gray-800 px-4 py-2 text-sm hover:bg-gray-700">Cancel</button>
            <button type="button" onClick={onGuestReset} className="rounded-lg bg-purple-700 px-4 py-2 text-sm font-semibold hover:bg-purple-600">Reset session</button>
          </div>
        </dialog>
      )}
    </header>
  );
}

// ── Swipeable Card ──

function SwipeableCard({
  children,
  onSwipeLeft,
  onSwipeRight,
  isSwiping,
}: {
  children: React.ReactNode;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  isSwiping?: boolean;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const startX = useRef(0);
  const currentX = useRef(0);
  const isDragging = useRef(false);
  const [offset, setOffset] = useState(0);
  const [exitDir, setExitDir] = useState<"left" | "right" | null>(null);

  const THRESHOLD = 80;

  const handleStart = (x: number) => {
    isDragging.current = true;
    startX.current = x;
    currentX.current = x;
  };

  const handleMove = (x: number) => {
    if (!isDragging.current) return;
    currentX.current = x;
    const dx = x - startX.current;
    setOffset(dx);
  };

  const handleEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;

    if (offset > THRESHOLD) {
      setExitDir("right");
      setTimeout(onSwipeRight, 250);
    } else if (offset < -THRESHOLD) {
      setExitDir("left");
      setTimeout(onSwipeLeft, 250);
    }

    setOffset(0);
  };

  useEffect(() => {
    if (isSwiping) return;
    setExitDir(null);
  }, [isSwiping]);

  const onTouchStart = (e: React.TouchEvent) => handleStart(e.touches[0].clientX);
  const onTouchMove = (e: React.TouchEvent) => handleMove(e.touches[0].clientX);
  const onTouchEnd = () => handleEnd();
  const onMouseDown = (e: React.MouseEvent) => {
    if (e.target instanceof Element && e.target.closest("button, a")) return;
    e.preventDefault();
    handleStart(e.clientX);
  };
  const onMouseMove = (e: React.MouseEvent) => handleMove(e.clientX);
  const onMouseUp = () => handleEnd();
  const onMouseLeave = () => { if (isDragging.current) handleEnd(); };

  const rotation = offset * 0.05;
  const opacity = exitDir ? 0 : 1;
  const translateX = exitDir === "left" ? -400 : exitDir === "right" ? 400 : offset;
  const showLabel = Math.abs(offset) > 30;

  return (
    <div
      ref={cardRef}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        isDragging.current = false;
        setOffset(0);
      }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseLeave}
      className="relative touch-pan-y select-none cursor-grab active:cursor-grabbing"
      style={{
        transform: translateX ? `translateX(${translateX}px) rotate(${rotation}deg)` : "none",
        opacity,
        transition: isDragging.current ? "none" : "all 0.3s ease-out",
      }}
    >
      {showLabel && offset < 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <span className="text-red-400 font-bold text-lg bg-red-900/60 px-4 py-2 rounded-xl border-2 border-red-400 -rotate-12">
            Not interested
          </span>
        </div>
      )}
      {showLabel && offset > 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <span className="text-green-400 font-bold text-lg bg-green-900/60 px-4 py-2 rounded-xl border-2 border-green-400 rotate-12">
            Liked it
          </span>
        </div>
      )}
      {children}
    </div>
  );
}

// ── Flippable Card ──

interface MovieDetails {
  runtime: number | null;
  genres: string[];
  director: string | null;
  cast: { name: string; character: string }[];
  tagline: string | null;
  original_language?: string;
  original_title?: string;
  spoken_languages?: { iso_639_1: string }[];
}

function providersMatchRegion(providers: Movie["providers"], region: WatchRegion) {
  return providers?.link?.match(/[?&]locale=([A-Z]{2})(?:&|$)/i)?.[1]?.toUpperCase() === region;
}

function ResultCard({ movie, index, region, contentType = "movie", preferOriginalTitle = false }: { movie: Movie; index: number; region: WatchRegion; contentType?: "movie" | "show"; preferOriginalTitle?: boolean }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const pendingDetails = useRef(false);
  const [detailsError, setDetailsError] = useState(false);
  const runtime = details?.runtime ?? movie.runtime;
  const originalLanguageCode = details?.original_language ?? movie.original_language;
  const originalLanguage = movieLanguageName(originalLanguageCode);
  const originalTitle = details?.original_title?.trim() || movie.original_title?.trim();
  const showOriginalTitle = preferOriginalTitle && originalLanguageCode !== "en" && Boolean(originalTitle && originalTitle !== movie.title);
  const displayTitle = showOriginalTitle ? originalTitle : movie.title;
  const trailerQuery = [originalTitle || movie.title, movie.release_date?.slice(0, 4),
    contentType === "show" ? "TV series official trailer" : "official trailer"].filter(Boolean).join(" ");
  const trailerLink = (
    <a
      onClick={()=>trackResults("trailer","card")}
      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(trailerQuery)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Find the trailer for ${movie.title} on YouTube (opens in a new tab)`}
      className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-red-200 hover:underline"
    >
      <span aria-hidden="true">▶</span> YouTube trailer
    </a>
  );
  const spokenLanguages = [...new Set((details?.spoken_languages ?? movie.spoken_languages ?? [])
    .map((entry) => movieLanguageName(entry.iso_639_1)).filter(Boolean))];
  const [localProviders, setLocalProviders] = useState<Movie["providers"]>();
  const savedProvidersMatchRegion = providersMatchRegion(movie.providers, region);
  const providers = localProviders ?? (savedProvidersMatchRegion ? movie.providers : undefined);

  const toggleDetails = () => {
    setDetailsOpen(!detailsOpen);
    if (detailsOpen || pendingDetails.current) return;
    if (!details) {
      pendingDetails.current = true;
      setDetailsError(false);
      const url = contentType === "show"
        ? `/api/shows/details?showId=${movie.id}`
        : `/api/movies/details?movieId=${movie.id}`;
      fetch(url, { signal: AbortSignal.timeout?.(8000) })
        .then(async (response) => {
          if (!response.ok) throw new Error("Details unavailable");
          setDetails(await response.json());
        })
        .catch(() => setDetailsError(true))
        .finally(() => { pendingDetails.current = false; });
    }

    if (!savedProvidersMatchRegion && !localProviders) {
      const providerUrl = contentType === "show"
        ? `/api/shows/providers?showId=${movie.id}`
        : `/api/movies/providers?movieId=${movie.id}`;
      fetch(providerUrl, { signal: AbortSignal.timeout?.(8000) })
        .then((response) => response.ok ? response.json() : undefined)
        .then(setLocalProviders)
        .catch(() => {});
    }
  };

  const formatRuntime = (min: number) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  return (
    <div className="relative">
      {!detailsOpen ? (
        <div className="flex min-h-[252px] overflow-hidden rounded-2xl border border-gray-800/50 bg-gray-900/80 shadow-lg sm:min-h-[320px]">
          <div className="relative w-[37%] shrink-0 sm:w-[40%]">
            {movie.poster_path ? (
              <img
                src={posterUrl(movie.poster_path, "w342")}
                alt={movie.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gray-800 flex items-center justify-center text-gray-600 text-xs">
                No poster
              </div>
            )}
            {index === 0 && (
              <div className="absolute top-2 left-2 bg-amber-500 text-gray-900 text-[10px] font-bold px-2 py-0.5 rounded-full shadow">
                #1 Pick
              </div>
            )}
            <div className="absolute inset-x-1.5 bottom-2 flex flex-wrap items-center gap-1">
              <span className="bg-black/80 text-amber-400 rounded-md px-1.5 py-1 text-xs font-bold sm:text-sm">
                ★ {movie.vote_average?.toFixed(1)}
              </span>
              {movie.certification && movie.certification !== "NR" && (
                <span className="bg-black/80 text-gray-300 rounded-md px-1.5 py-1 text-xs font-medium sm:text-sm">
                  {movie.certification}
                </span>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3 sm:p-4">
            <div>
              <h3 className="line-clamp-2 text-base font-bold leading-tight text-white sm:text-xl">
                {contentType==="movie" ? <a href={"/movies/"+movie.id} className="hover:underline"><bdi>{displayTitle}</bdi></a> : <bdi>{displayTitle}</bdi>}
              </h3>
              {showOriginalTitle && <p className="mt-1 line-clamp-1 text-xs text-gray-300">{movie.title}</p>}
              <p className="mt-1 text-xs text-gray-300 sm:text-sm">
                {movie.release_date?.slice(0, 4)}
              {runtime ? ` · ${runtime} min` : " · Runtime unavailable"}</p>
              {movie.reason && (
                <p className="mt-2 line-clamp-3 text-xs font-medium leading-snug text-purple-200 sm:text-sm">
                  ✨ {movie.reason}
                </p>
              )}
              {movie.overview && (
                <p className="mt-2 line-clamp-2 text-xs leading-snug text-gray-300 sm:text-sm">
                  {movie.overview}
                </p>
              )}
            </div>
            <div className="space-y-1 border-t border-gray-700/70 pt-1.5">
              {(() => {
                const flat = dedupeProviders(providers?.flatrate || []);
                const rentBuy = dedupeProviders([...(providers?.rent || []), ...(providers?.buy || [])]);
                const list = flat.length > 0 ? flat : rentBuy;
                const label = flat.length > 0 ? "Stream" : rentBuy.length > 0 ? "Rent/Buy" : null;
                if (!label || !providers?.link) {
                  return <p className="text-xs text-gray-300">No local watch listing</p>;
                }
                return (
                  <a
                    href={providers.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {e.stopPropagation();trackResults("watch","card");}}
                    className="flex min-w-0 flex-wrap items-center gap-1 hover:opacity-80"
                  >
                    <span className="w-full text-xs text-gray-200">{label} · {list.map(p=>p.provider_name).join(", ")}</span>
                    {list.slice(0, 3).map((p) => (
                      <img
                        key={p.provider_id}
                        src={`${TMDB_IMG}/w45${p.logo_path}`}
                        alt={p.provider_name}
                        title={p.provider_name}
                        className="size-5 rounded sm:size-6"
                      />
                    ))}
                    {list.length > 3 && <span className="text-xs text-gray-300">+{list.length - 3}</span>}
                  </a>
                );
              })()}
              <div className="flex flex-wrap items-center gap-x-3">
                <button type="button" onClick={toggleDetails} className="inline-flex min-h-8 items-center text-xs font-semibold text-purple-200 hover:underline">
                  Details <span aria-hidden="true" className="ml-1">→</span>
                </button>
                {trailerLink}
              </div>
            </div>
          </div>
        </div>

      ) : (
        <div className="min-w-0 rounded-2xl border border-gray-800/50 bg-gray-900 shadow-lg">
          {/* Compact header */}
          <div className="px-4 pt-4 pb-2 border-b border-gray-800/50">
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-white font-bold text-lg leading-tight line-clamp-1 flex-1 mr-2">
                {contentType==="movie" ? <a href={"/movies/"+movie.id} className="hover:underline"><bdi>{displayTitle}</bdi></a> : <bdi>{displayTitle}</bdi>}
              </h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-amber-400 font-bold text-sm">★ {movie.vote_average?.toFixed(1)}</span>
                {movie.certification && movie.certification !== "NR" && (
                  <span className="text-gray-400 bg-gray-800 px-1.5 py-0.5 rounded text-xs">{movie.certification}</span>
                )}
              </div>
            </div>
            {showOriginalTitle && <p className="mb-1 text-sm text-gray-300">{movie.title}</p>}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400">
              <span>{movie.release_date?.slice(0, 4)}</span>
              {runtime && <><span>·</span><span>{formatRuntime(runtime)}</span></>}
              {details?.director && <><span>·</span><span>{contentType === "show" ? "Creator" : "Dir."} {details.director}</span></>}
              {details?.genres && details.genres.length > 0 && (
                <><span>·</span><span>{details.genres.join(", ")}</span></>
              )}
            </div>
            {details?.cast && details.cast.length > 0 && (
              <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                {details.cast.map((c: { name: string }) => c.name).join(", ")}
              </p>
            )}
            {movie.reason && (
              <p className="text-purple-400 text-xs font-medium mt-1.5">✨ {movie.reason}</p>
            )}
          </div>

          {originalLanguage && (
            <div className="space-y-1 px-4 pt-3 text-xs text-gray-300 sm:px-5">
              <p>Original language: {originalLanguage}</p>
              {spokenLanguages.length > 1 && <p>Spoken languages: {spokenLanguages.join(", ")}</p>}
            </div>
          )}

          {/* Full synopsis — main content */}
          <div data-testid="movie-synopsis" className="flow-root px-4 py-4 sm:px-5">
            {movie.overview ? (
              <p className="break-words text-base leading-relaxed text-gray-200">
                {movie.overview}
              </p>
            ) : (
              <p className="text-gray-500 text-center">No description available</p>
            )}
            {detailsError && <p className="mt-2 text-xs text-gray-400">More details couldn’t load. Close and reopen to retry.</p>}
          </div>

          {/* Compact footer */}
          <div data-testid="movie-watch-options" className="space-y-3 border-t border-gray-800/70 px-4 pb-4 pt-3 sm:px-5">
            {(() => {
              const flat = dedupeProviders(providers?.flatrate || []);
              const rentBuy = dedupeProviders([...(providers?.rent || []), ...(providers?.buy || [])]);
              const list = flat.length > 0 ? flat : rentBuy;
              const label = flat.length > 0 ? "Stream on" : rentBuy.length > 0 ? "Rent or buy on" : null;
              if (!label || !providers?.link) {
                return (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-300 text-xs">No streaming listing for the selected country</span>
                  </div>
                );
              }
              return (
                <a
                  href={providers.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="block hover:opacity-80 transition-opacity"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-gray-500 text-xs">{label} &middot; {WATCH_REGIONS[region]}</span>
                    <span className="text-purple-400 text-xs font-medium">View all →</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {list.slice(0, 4).map((p) => (
                      <span key={p.provider_id} className="flex items-center gap-1 bg-gray-800/60 rounded-full pl-1 pr-2 py-0.5">
                        <img src={`${TMDB_IMG}/w45${p.logo_path}`} alt="" className="w-5 h-5 rounded-full" />
                        <span className="text-gray-300 text-xs">{p.provider_name}</span>
                      </span>
                    ))}
                  </div>
                </a>
              );
            })()}
            <div className="flex flex-wrap items-center gap-x-3">
              <button type="button" onClick={toggleDetails} className="inline-flex min-h-10 items-center rounded-lg border border-gray-700 px-3 text-sm font-semibold text-purple-200 hover:bg-gray-800">Close details</button>
              {trailerLink}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
