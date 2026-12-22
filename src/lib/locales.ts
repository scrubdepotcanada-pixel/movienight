export const languages = { en: "English", fa: "فارسی", es: "Español", fr: "Français" };
export type Language = keyof typeof languages;
export type Translation = Exclude<Language, "en">;
export const translations: Translation[] = ["fa", "es", "fr"];
export function translated(value?: string | null): value is Translation {
  return translations.some(lang => lang === value);
}

export const services = ["netflix", "disney-plus", "prime-video", "apple-tv-plus"];
export const genreNames = {
  action: ["اکشن", "acción", "action"],
  comedy: ["کمدی", "comedia", "comédie"],
  drama: ["درام", "drama", "drame"],
  horror: ["ترسناک", "terror", "horreur"],
  "sci-fi": ["علمی‌تخیلی", "ciencia ficción", "science-fiction"],
  romance: ["عاشقانه", "romance", "romance"],
  thriller: ["دلهره‌آور", "suspenso", "thriller"],
  animation: ["انیمیشن", "animación", "animation"],
  documentary: ["مستند", "documentales", "documentaires"],
  fantasy: ["فانتزی", "fantasía", "fantastique"],
  family: ["خانوادگی", "para toda la familia", "en famille"],
  mystery: ["معمایی", "misterio", "mystère"],
};
export const pilot = ["/", "/movies-like/a-separation", "/iranian-movies", "/faq", "/genres", "/watch",
  ...Object.keys(genreNames).map(s => "/genres/" + s), ...services.map(s => "/watch/" + s)];
export function localPath(lang: Language, path: string) {
  return lang === "en" ? path : "/" + lang + (path === "/" ? "" : path);
}
export function basePath(path: string) {
  return path.replace(/^\/(fa|es|fr)(?=\/|$)/, "") || "/";
}
