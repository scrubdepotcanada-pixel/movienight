"use client";

import JustWatchCredit from "@/components/JustWatchCredit";
import { useEffect, useState, type ComponentProps } from "react";
import { genreName } from "@/lib/home-i18n";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Image from "next/image";
import CountrySwitch from "./CountrySwitch";
import { trackResults } from "@/lib/results-funnel";
import type { Translation } from "@/lib/locales";
import type { Movie } from "@/lib/tmdb";
import type { RankedMovie } from "@/lib/recommendation-ranking";

const labels = {
  fa: {
    who:"چه کسی تماشا می‌کند؟", tiers:["کودکان","کل خانواده","نوجوانان","بزرگسالان"],
    pickTitle:"۳ فیلم محبوبتان را انتخاب کنید", pickSub:"روی پوسترها بزنید. پیدا می‌کنیم بعدش چه ببینید.",
    all:"همه", picked:(n:number)=>`${n.toLocaleString("fa")} از ۳ انتخاب`, more:(n:number)=>`${n.toLocaleString("fa")} مورد دیگر انتخاب کنید`,
    showMore:"فیلم‌های بیشتر", clear:"پاک کردن", home:"خانه", pick:"انتخاب", searchTab:"جست‌وجو", saved:"ذخیره‌ها", premium:"پریمیوم", pick3:"انتخاب ۳ فیلم",
    search:"جست‌وجوی نام فیلم", go:"جست‌وجو", find:"پیشنهاد فیلم", back:"تغییر انتخاب‌ها",
    age:"سقف رده‌بندی سنی آمریکا", any:"همه", waiting:"در حال جست‌وجو…",
    empty:"نتیجه‌ای پیدا نشد. نام دیگری را امتحان کنید یا کشور و رده‌بندی سنی را بررسی کنید.",
    error:"جست‌وجو انجام نشد. دوباره تلاش کنید.", results:"پیشنهادهای شما", remove:"حذف",
    fans:"برای طرفداران", like:"شبیه", based:"بر اساس انتخاب‌های شما", votes:"رأی", rent:"اجاره یا خرید",
  },
  es: {
    who:"¿Quién ve?", tiers:["Niños","Toda la familia","Adolescentes","Adultos"],
    pickTitle:"Elige 3 películas que te encanten", pickSub:"Toca los pósteres. Encontraremos qué ver después.",
    all:"Todas", picked:(n:number)=>`${n} de 3 elegidas`, more:(n:number)=>`Elige ${n} más`,
    showMore:"Más películas", clear:"Borrar", home:"Inicio", pick:"Elegir", searchTab:"Buscar", saved:"Guardadas", premium:"Premium", pick3:"Elegir 3",
    search:"Buscar por título", go:"Buscar", find:"Recomiéndame películas", back:"Cambiar selección",
    age:"Clasificación máxima de EE. UU.", any:"Todas", waiting:"Buscando…",
    empty:"Sin resultados. Prueba otro título o revisa el país y la clasificación.",
    error:"No se pudo completar la consulta. Inténtalo de nuevo.", results:"Tus recomendaciones", remove:"Quitar",
    fans:"Para fans de", like:"Se parece a", based:"Según tus favoritas", votes:"votos", rent:"Alquiler o compra",
  },
  fr: {
    who:"Qui regarde ?", tiers:["Enfants","Toute la famille","Ados","Adultes"],
    pickTitle:"Choisissez 3 films que vous aimez", pickSub:"Touchez les affiches. On trouvera quoi regarder ensuite.",
    all:"Tous", picked:(n:number)=>`${n} sur 3 choisis`, more:(n:number)=>`Encore ${n} à choisir`,
    showMore:"Plus de films", clear:"Effacer", home:"Accueil", pick:"Choisir", searchTab:"Rechercher", saved:"Favoris", premium:"Premium", pick3:"Choisir 3",
    search:"Rechercher un titre", go:"Rechercher", find:"Trouver des films", back:"Modifier ma sélection",
    age:"Classification américaine maximale", any:"Toutes", waiting:"Recherche en cours…",
    empty:"Aucun résultat. Essayez un autre titre ou vérifiez le pays et la classification.",
    error:"La recherche a échoué. Réessayez.", results:"Vos suggestions", remove:"Retirer",
    fans:"Pour les fans de", like:"Similaire à", based:"D’après vos favoris", votes:"votes", rent:"Location ou achat",
  },
};

export const pickerText = labels;

export function LocalCountry({region, labels, compact}: Pick<ComponentProps<typeof CountrySwitch>, "region" | "labels" | "compact">) {
  const router = useRouter();
  const {status} = useSession();
  const [premium, setPremium] = useState(false);
  useEffect(() => {
    if (status !== "authenticated") return;
    const controller = new AbortController();
    fetch("/api/premium",{signal:controller.signal}).then(r => r.json()).then(data => setPremium(!!data.isPremium)).catch(() => {});
    return () => controller.abort();
  }, [status]);
  return <CountrySwitch region={region} labels={labels} compact={compact} isPremium={status === "authenticated" && premium} onChange={() => router.refresh()} />;
}

const button = "rounded-xl bg-purple-700 px-4 py-3 font-bold text-white hover:bg-purple-600 disabled:opacity-50";

const MOVIE_GENRES = [28, 35, 18, 27, 878, 10749, 53, 16, 14, 99, 10751, 9648];
const TIERS = [{icon:"🧸", rating:"G"}, {icon:"🏡", rating:"PG"}, {icon:"🎒", rating:"PG-13"}, {icon:"🎟️", rating:""}];

/** Pick 3 for the Persian, Spanish and French pages: the app's poster grid, then recommendations. */
export function LocalPicker({lang, country, details, footer}: {lang:Translation; country:string; details:string; footer?: React.ReactNode}) {
  const t = labels[lang];
  const [query, setQuery] = useState("");
  const [age, setAge] = useState("PG");
  const [genre, setGenre] = useState<number | null>(null);
  const [grid, setGrid] = useState<Movie[]>([]);
  const [page, setPage] = useState(1);
  const [gridBusy, setGridBusy] = useState(true);
  const [picks, setPicks] = useState<Movie[]>([]);
  const [matches, setMatches] = useState<Movie[]>([]);
  const [results, setResults] = useState<{country:string; movies:RankedMovie[]}>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // Poster grid in the page's language, following the age cap and genre.
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), lang });
    if (age) params.set("maxRating", age);
    if (genre) params.set("genre", String(genre));
    fetch("/api/movies/popular-grid?" + params, { signal: controller.signal })
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data: { movies?: Movie[] }) => {
        setGrid((old) => {
          const next = page === 1 ? [] : old;
          const known = new Set(next.map((m) => m.id));
          return [...next, ...(data.movies ?? []).filter((m) => !known.has(m.id))];
        });
        setGridBusy(false);
      })
      .catch(() => { if (!controller.signal.aborted) { setGridBusy(false); setMessage(t.error); } });
    return () => controller.abort();
  }, [page, age, genre, lang, t.error]);

  const changeFilter = (next: () => void) => { next(); setPage(1); setGrid([]); setGridBusy(true); setMessage(""); };
  const toggle = (m: Movie) => setPicks((old) => old.some((p) => p.id === m.id)
    ? old.filter((p) => p.id !== m.id) : old.length >= 5 ? old : [...old, m]);

  async function run(generate:boolean) {
    if (busy || (generate ? picks.length < 3 : !query.trim())) return;
    setBusy(true);
    setMessage("");
    if (!generate) setMatches([]);
    try {
      const res = generate ? await fetch("/api/movies/for-you?lang="+lang, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({moviePicks:picks.map(m => ({tmdbId:m.id,title:m.title})), guestMaxRating:age}),
      }) : await fetch("/api/movies/search?"+new URLSearchParams({lang,q:query.trim(),maxRating:age}));
      if (!res.ok) throw new Error();
      const data = await res.json();
      const movies = generate ? data.movies : data;
      trackResults(generate ? "recommendations" : "search", "picker_"+lang, String(movies.length));
      if (!movies.length) setMessage(t.empty);
      else if (generate) { setResults({country,movies}); window.scrollTo({ top: 0 }); }
      else setMatches(movies);
    } catch { setMessage(t.error); }
    finally { setBusy(false); }
  }

  if (results?.country === country) return <div className="mt-6">
    <button className={button} onClick={() => setResults(undefined)}>{t.back}</button>
    <h2 className="my-4 text-xl font-bold">{t.results} · {country} · {results.movies.length}</h2>
    <ol className="grid gap-4 md:grid-cols-2">
      {results.movies.map(m => {
        const match = m.reason?.match(/^(Recommended for fans of|Listed as similar to) (.+)$/);
        const reason = match ? (match[1].startsWith("Listed") ? t.like : t.fans) + " " + match[2]
          : m.recommendationSource === "catalog" ? m.vote_count?.toLocaleString(lang) + " " + t.votes
          : t.based + " · " + picks.map(p=>p.title).join(" / ");
        const providers = m.providers.flatrate?.map(p=>p.provider_name).join(" · ");
        return <li key={m.id} className="flex items-start gap-3 rounded-2xl bg-gray-950 p-3">
          {m.poster_path && <Image width={120} height={180} className="w-1/3 rounded-lg" alt="" src={"https://image.tmdb.org/t/p/w342"+m.poster_path} />}
          <div className="min-w-0 text-sm">
            <h3 className="text-lg font-semibold"><bdi>{m.title}</bdi></h3>
            <p>{m.release_date.slice(0,4)} · {m.certification} · ★ {m.vote_average.toFixed(1)}</p>
            <p className="my-2 text-fuchsia-300">{reason}</p>
            <p className="text-gray-300">{m.overview}</p>
            <p className="mt-2">{providers || t.rent}</p>
            <a className="text-purple-300 underline" href={"/movies/"+m.id}>{details}</a>
          </div>
        </li>;
      })}
    </ol>
    <JustWatchCredit className="mt-3" />
    {footer && <div className="sticky bottom-0 z-50 -mx-5 mt-4 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">{footer}</div>}
  </div>;

  const shown = matches.length ? matches : grid;
  const count = picks.length;
  return <div>
    {/* Who's watching */}
    <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
      <span className="shrink-0 self-center text-sm text-gray-300">{t.who}</span>
      {TIERS.map((tier, index) => <button key={tier.rating || "any"} type="button" aria-pressed={age === tier.rating}
        onClick={() => changeFilter(() => setAge(tier.rating))}
        className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition ${age === tier.rating ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-300 hover:text-white"}`}>
        {tier.icon} {t.tiers[index]}
      </button>)}
    </div>

    {/* Pick 3 — like the app */}
    <div className="mb-4 flex items-center gap-4 rounded-3xl border-2 border-purple-600/70 bg-gradient-to-br from-purple-950/80 to-gray-950 px-4 py-4 shadow-lg shadow-purple-900/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/popcorn-clapperboard.png" alt="" width={40} height={60} className="h-[60px] w-10 shrink-0" />
      <div className="min-w-0">
        <h2 className="text-xl font-bold text-white sm:text-2xl">{t.pickTitle}</h2>
        <p className="mt-0.5 text-sm text-gray-300">{t.pickSub}</p>
        <div aria-hidden="true" className="mt-2 flex gap-1.5">
          {[0, 1, 2].map((n) => <span key={n} className={`h-2.5 w-2.5 rounded-full ${n < count ? "bg-purple-400" : "bg-gray-600"}`} />)}
        </div>
      </div>
    </div>

    {/* Genres */}
    <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
      {[null, ...MOVIE_GENRES].map((id) => <button key={id ?? "all"} type="button" aria-pressed={genre === id}
        onClick={() => changeFilter(() => { setGenre(id); setMatches([]); setQuery(""); })}
        className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition ${genre === id && !matches.length ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-300 hover:text-white"}`}>
        {id ? genreName(id, lang) : t.all}
      </button>)}
    </div>

    {/* Search */}
    <form className="relative mb-4" onSubmit={(e) => { e.preventDefault(); void run(false); }}>
      <input className="min-h-11 w-full rounded-full border border-gray-700/60 bg-gray-800/60 ps-10 pe-24 text-base text-white placeholder-gray-500 focus:border-purple-500/60 focus:outline-none"
        type="search" value={query} placeholder={t.search} aria-label={t.search}
        onChange={(e) => { setQuery(e.target.value); if (!e.target.value) setMatches([]); }} />
      <span aria-hidden="true" className="absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-500">🔍</span>
      {matches.length > 0
        ? <button type="button" onClick={() => { setMatches([]); setQuery(""); }} className="absolute end-1.5 top-1/2 min-h-8 -translate-y-1/2 rounded-full px-3 text-sm text-gray-300">{t.clear}</button>
        : <button disabled={busy || !query.trim()} className="absolute end-1.5 top-1/2 min-h-8 -translate-y-1/2 rounded-full bg-purple-700 px-3 text-sm font-semibold text-white disabled:opacity-40">{t.go}</button>}
    </form>

    <div role="status" className="mb-2 text-sm text-gray-300">{busy ? t.waiting : message}</div>

    {/* Poster grid */}
    {gridBusy && !shown.length ? (
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {Array.from({ length: 12 }, (_, n) => <div key={n} className="aspect-[2/3] animate-pulse rounded-xl bg-gray-800/60" />)}
      </div>
    ) : (
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {shown.map((m) => {
          const selected = picks.some((p) => p.id === m.id);
          const full = count >= 5 && !selected;
          return <button key={m.id} type="button" onClick={() => toggle(m)} disabled={full} aria-pressed={selected}
            aria-label={m.title}
            className={`relative overflow-hidden rounded-xl text-start transition ${selected ? "ring-3 ring-purple-400 scale-[1.03] shadow-lg shadow-purple-500/30" : full ? "opacity-40" : "hover:scale-[1.02]"}`}>
            {m.poster_path
              ? <Image width={185} height={278} className="aspect-[2/3] w-full object-cover" alt="" src={"https://image.tmdb.org/t/p/w342" + m.poster_path} />
              : <div className="flex aspect-[2/3] items-center justify-center bg-gray-800 p-2 text-center text-xs text-gray-300"><bdi>{m.title}</bdi></div>}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6 text-xs font-medium text-white">
              <bdi className="line-clamp-2">{m.title}</bdi>
              <span className="block text-[10px] text-gray-300" dir="ltr">{m.release_date?.slice(0, 4)}</span>
            </span>
            {selected && <span aria-hidden="true" className="absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-purple-500 text-sm font-bold text-white">✓</span>}
          </button>;
        })}
      </div>
    )}
    {!matches.length && grid.length > 0 && (
      <div className="mt-5 text-center">
        <button type="button" disabled={gridBusy} onClick={() => { setGridBusy(true); setPage((n) => n + 1); }}
          className="rounded-full bg-gray-800 px-6 py-2.5 text-sm font-medium text-gray-200 hover:bg-gray-700 disabled:opacity-50">
          {gridBusy ? t.waiting : t.showMore}
        </button>
      </div>
    )}

    {/* Picks bar, then the tab bar */}
    <div className="sticky bottom-0 z-50 -mx-5 mt-4 border-t border-gray-800/50 bg-[#0a0a1a]/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="flex gap-1.5">
            {[0, 1, 2].map((n) => <span key={n} className={`h-2.5 w-2.5 rounded-full ${n < count ? "bg-purple-400" : "bg-gray-700"}`} />)}
          </div>
          <span className="text-sm text-gray-300">{t.picked(Math.min(count, 3))}</span>
        </div>
        <button type="button" onClick={() => void run(true)} disabled={count < 3 || busy}
          className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition ${count >= 3 ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white" : "border border-purple-400/60 bg-purple-400/10 text-purple-100"}`}>
          {busy ? t.waiting : count >= 3 ? t.find : t.more(3 - count)}
        </button>
      </div>
      {footer && <div className="mt-3 sm:hidden">{footer}</div>}
    </div>
  </div>;
}
