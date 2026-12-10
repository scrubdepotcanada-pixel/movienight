export const MOVIE_LANGUAGES = [
  { code: "ar", name: "Arabic", flag: "🇸🇦" },
  { code: "bn", name: "Bengali", flag: "🇮🇳" },
  { code: "zh", name: "Chinese", flag: "🇨🇳" },
  { code: "da", name: "Danish", flag: "🇩🇰" },
  { code: "nl", name: "Dutch", flag: "🇳🇱" },
  { code: "en", name: "English", flag: "🇬🇧" },
  { code: "tl", name: "Filipino", flag: "🇵🇭" },
  { code: "fr", name: "French", flag: "🇫🇷" },
  { code: "de", name: "German", flag: "🇩🇪" },
  { code: "he", name: "Hebrew", flag: "🇮🇱" },
  { code: "hi", name: "Hindi", flag: "🇮🇳" },
  { code: "it", name: "Italian", flag: "🇮🇹" },
  { code: "ja", name: "Japanese", flag: "🇯🇵" },
  { code: "kn", name: "Kannada", flag: "🇮🇳" },
  { code: "ko", name: "Korean", flag: "🇰🇷" },
  { code: "ml", name: "Malayalam", flag: "🇮🇳" },
  { code: "mr", name: "Marathi", flag: "🇮🇳" },
  { code: "fa", name: "Persian (Farsi)", flag: "🇮🇷" },
  { code: "pl", name: "Polish", flag: "🇵🇱" },
  { code: "pt", name: "Portuguese", flag: "🇧🇷" },
  { code: "pa", name: "Punjabi", flag: "🇮🇳" },
  { code: "ru", name: "Russian", flag: "🇷🇺" },
  { code: "es", name: "Spanish", flag: "🇪🇸" },
  { code: "sv", name: "Swedish", flag: "🇸🇪" },
  { code: "ta", name: "Tamil", flag: "🇮🇳" },
  { code: "te", name: "Telugu", flag: "🇮🇳" },
  { code: "th", name: "Thai", flag: "🇹🇭" },
  { code: "tr", name: "Turkish", flag: "🇹🇷" },
] as const;

export function normalizeMovieLanguage(value?: string | null): string {
  const code = value?.trim().toLowerCase() ?? "";
  if (code === "iw") return "he";
  if (code === "fil") return "tl";
  return code;
}

export function isVerifiedMovieLanguage(movie: {
  original_language?: string;
  spoken_languages?: { iso_639_1: string }[];
}, selected: string): boolean {
  const code = normalizeMovieLanguage(selected);
  return Boolean(code && normalizeMovieLanguage(movie.original_language) === code &&
    Array.isArray(movie.spoken_languages) && movie.spoken_languages.some(
      (entry) => normalizeMovieLanguage(entry.iso_639_1) === code,
    ));
}

export function movieLanguageName(value?: string | null) {
  const code = normalizeMovieLanguage(value);
  if (!/^[a-z]{2}$/.test(code) || code === "xx") return null;
  const names = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });
  return MOVIE_LANGUAGES.find((entry) => entry.code === code)?.name ?? names.of(code) ?? null;
}
