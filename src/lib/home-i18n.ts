/** Home screen text for the English picker and the Persian, Spanish and French pages. */
export type HomeLang = "en" | "fa" | "es" | "fr";

export interface HomeText {
  title: string;
  subtitle: string;
  tabs: Record<"for-you" | "movies" | "shows" | "theaters", string>;
  /** First tab when nothing is saved. */
  popular: string;
  /** First tab based on the latest saved title. */
  like: (title: string) => string;
  tonightsPick: string;
  explore: string;
  save: (title: string) => string;
  saved: (title: string) => string;
  trendingNow: string;
  nowPlayingIn: (country: string) => string;
  newInTheaters: string;
  tapShowtimes: string;
  /** Shown instead of the showtimes hint where theaters and times aren't available. */
  noShowtimes: string;
  showtimesNearYou: string;
  details: string;
  inTheatersSince: (date: string) => string;
  getPicks: string;
  getPicksText: string;
  loadError: string;
  tryAgain: string;
  loading: string;
  /** Words added to a movie title for Google's showtimes search. */
  showtimesQuery: string;
  /** Locale for dates and country names (Gregorian calendar everywhere). */
  locale: string;
}

export const HOME_TEXT: Record<HomeLang, HomeText> = {
  en: {
    title: "What are we watching tonight?",
    subtitle: "Less scrolling. More watching.",
    tabs: { "for-you": "For you", movies: "Movies", shows: "TV shows", theaters: "In theaters" },
    popular: "Popular",
    like: (t) => `Like ${t}`,
    tonightsPick: "Tonight's pick",
    explore: "Explore",
    save: (t) => `Save ${t}`,
    saved: (t) => `Saved ${t}`,
    trendingNow: "Trending now",
    nowPlayingIn: (c) => `Now playing in ${c}`,
    newInTheaters: "New in theaters",
    tapShowtimes: "Tap Showtimes to see theaters and times near you.",
    noShowtimes: "Here's what's playing in theaters now.",
    showtimesNearYou: "Showtimes near you",
    details: "Details",
    inTheatersSince: (d) => `In theaters since ${d}`,
    getPicks: "Get picks made for you",
    getPicksText: "Pick 3 favorites below and we'll find what to watch next.",
    loadError: "Couldn't load tonight's picks.",
    tryAgain: "Try again",
    loading: "Loading",
    showtimesQuery: "showtimes near me",
    locale: "en-US",
  },
  fa: {
    title: "امشب چه ببینیم؟",
    subtitle: "کمتر بگردید. بیشتر تماشا کنید.",
    tabs: { "for-you": "برای شما", movies: "فیلم‌ها", shows: "سریال‌ها", theaters: "در سینماها" },
    popular: "پرطرفدار",
    like: (t) => `شبیه ${t}`,
    tonightsPick: "پیشنهاد امشب",
    explore: "ببینید",
    save: (t) => `ذخیره ${t}`,
    saved: (t) => `${t} ذخیره شد`,
    trendingNow: "پرطرفدار این هفته",
    nowPlayingIn: (c) => `در حال اکران در ${c}`,
    newInTheaters: "تازه‌های سینما",
    tapShowtimes: "برای دیدن سینماها و سانس‌های نزدیک، روی «سانس‌ها» بزنید.",
    noShowtimes: "فیلم‌هایی که این روزها روی پرده‌اند.",
    showtimesNearYou: "سانس‌های نزدیک شما",
    details: "جزئیات",
    inTheatersSince: (d) => `در سینما از ${d}`,
    getPicks: "پیشنهادهای مخصوص شما",
    getPicksText: "۳ فیلم محبوبتان را پایین انتخاب کنید تا پیدا کنیم بعدش چه ببینید.",
    loadError: "پیشنهادهای امشب بارگیری نشد.",
    tryAgain: "دوباره امتحان کنید",
    loading: "در حال بارگیری",
    showtimesQuery: "سانس سینما نزدیک من",
    locale: "fa-u-ca-gregory",
  },
  es: {
    title: "¿Qué vemos esta noche?",
    subtitle: "Menos buscar. Más ver.",
    tabs: { "for-you": "Para ti", movies: "Películas", shows: "Series", theaters: "En cines" },
    popular: "Populares",
    like: (t) => `Como ${t}`,
    tonightsPick: "La elección de esta noche",
    explore: "Explorar",
    save: (t) => `Guardar ${t}`,
    saved: (t) => `${t} guardada`,
    trendingNow: "Tendencias",
    nowPlayingIn: (c) => `En cartelera en ${c}`,
    newInTheaters: "Novedades en cines",
    tapShowtimes: "Toca Horarios para ver cines y horarios cerca de ti.",
    noShowtimes: "Esto es lo que está en cines ahora.",
    showtimesNearYou: "Horarios cerca de ti",
    details: "Detalles",
    inTheatersSince: (d) => `En cines desde el ${d}`,
    getPicks: "Recomendaciones para ti",
    getPicksText: "Elige 3 favoritas abajo y encontraremos qué ver después.",
    loadError: "No se pudieron cargar las recomendaciones de esta noche.",
    tryAgain: "Reintentar",
    loading: "Cargando",
    showtimesQuery: "cartelera horarios cerca de mí",
    locale: "es-MX",
  },
  fr: {
    title: "On regarde quoi ce soir ?",
    subtitle: "Moins chercher. Plus regarder.",
    tabs: { "for-you": "Pour vous", movies: "Films", shows: "Séries", theaters: "Au cinéma" },
    popular: "Populaires",
    like: (t) => `Comme ${t}`,
    tonightsPick: "Le choix du soir",
    explore: "Découvrir",
    save: (t) => `Enregistrer ${t}`,
    saved: (t) => `${t} enregistré`,
    trendingNow: "Tendances",
    nowPlayingIn: (c) => `À l’affiche en ${c}`,
    newInTheaters: "Nouveautés au cinéma",
    tapShowtimes: "Touchez Séances pour voir les cinémas et horaires près de chez vous.",
    noShowtimes: "Voici ce qui est à l’affiche en ce moment.",
    showtimesNearYou: "Séances près de chez vous",
    details: "Détails",
    inTheatersSince: (d) => `Au cinéma depuis le ${d}`,
    getPicks: "Des suggestions pour vous",
    getPicksText: "Choisissez 3 favoris ci-dessous et on trouvera quoi regarder ensuite.",
    loadError: "Impossible de charger les suggestions du soir.",
    tryAgain: "Réessayer",
    loading: "Chargement",
    showtimesQuery: "séances cinéma près de moi",
    locale: "fr-FR",
  },
};

/** TMDB genre names for movies and shows, by language. */
const GENRES: Record<number, [en: string, fa: string, es: string, fr: string]> = {
  28: ["Action", "اکشن", "Acción", "Action"],
  12: ["Adventure", "ماجراجویی", "Aventura", "Aventure"],
  16: ["Animation", "انیمیشن", "Animación", "Animation"],
  35: ["Comedy", "کمدی", "Comedia", "Comédie"],
  80: ["Crime", "جنایی", "Crimen", "Crime"],
  99: ["Documentary", "مستند", "Documental", "Documentaire"],
  18: ["Drama", "درام", "Drama", "Drame"],
  10751: ["Family", "خانوادگی", "Familia", "Familial"],
  14: ["Fantasy", "فانتزی", "Fantasía", "Fantastique"],
  36: ["History", "تاریخی", "Historia", "Histoire"],
  27: ["Horror", "ترسناک", "Terror", "Horreur"],
  10402: ["Music", "موسیقی", "Música", "Musique"],
  9648: ["Mystery", "معمایی", "Misterio", "Mystère"],
  10749: ["Romance", "عاشقانه", "Romance", "Romance"],
  878: ["Sci-Fi", "علمی‌تخیلی", "Ciencia ficción", "Science-fiction"],
  53: ["Thriller", "هیجان‌انگیز", "Suspense", "Thriller"],
  10752: ["War", "جنگی", "Bélica", "Guerre"],
  37: ["Western", "وسترن", "Western", "Western"],
  10759: ["Action & Adventure", "اکشن و ماجراجویی", "Acción y aventura", "Action et aventure"],
  10762: ["Kids", "کودکان", "Infantil", "Enfants"],
  10765: ["Sci-Fi & Fantasy", "علمی‌تخیلی و فانتزی", "Ciencia ficción y fantasía", "Science-fiction et fantastique"],
  10764: ["Reality", "واقع‌نما", "Reality", "Téléréalité"],
  10766: ["Soap", "سریال روزانه", "Telenovela", "Feuilleton"],
  10768: ["War & Politics", "جنگ و سیاست", "Guerra y política", "Guerre et politique"],
};
const COLUMN: Record<HomeLang, number> = { en: 0, fa: 1, es: 2, fr: 3 };

export function genreName(id: number, lang: HomeLang) {
  return GENRES[id]?.[COLUMN[lang]];
}
