"use client";

import JustWatchCredit from "@/components/JustWatchCredit";
import { useEffect, useState, type ComponentProps } from "react";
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
    search:"جست‌وجوی نام فیلم", go:"جست‌وجو", find:"پیشنهاد فیلم", back:"تغییر انتخاب‌ها",
    age:"سقف رده‌بندی سنی آمریکا", any:"همه", waiting:"در حال جست‌وجو…",
    empty:"نتیجه‌ای پیدا نشد. نام دیگری را امتحان کنید یا کشور و رده‌بندی سنی را بررسی کنید.",
    error:"جست‌وجو انجام نشد. دوباره تلاش کنید.", results:"پیشنهادهای شما", remove:"حذف",
    fans:"برای طرفداران", like:"شبیه", based:"بر اساس انتخاب‌های شما", votes:"رأی", rent:"اجاره یا خرید",
  },
  es: {
    search:"Buscar por título", go:"Buscar", find:"Recomiéndame películas", back:"Cambiar selección",
    age:"Clasificación máxima de EE. UU.", any:"Todas", waiting:"Buscando…",
    empty:"Sin resultados. Prueba otro título o revisa el país y la clasificación.",
    error:"No se pudo completar la consulta. Inténtalo de nuevo.", results:"Tus recomendaciones", remove:"Quitar",
    fans:"Para fans de", like:"Se parece a", based:"Según tus favoritas", votes:"votos", rent:"Alquiler o compra",
  },
  fr: {
    search:"Rechercher un titre", go:"Rechercher", find:"Trouver des films", back:"Modifier ma sélection",
    age:"Classification américaine maximale", any:"Toutes", waiting:"Recherche en cours…",
    empty:"Aucun résultat. Essayez un autre titre ou vérifiez le pays et la classification.",
    error:"La recherche a échoué. Réessayez.", results:"Vos suggestions", remove:"Retirer",
    fans:"Pour les fans de", like:"Similaire à", based:"D’après vos favoris", votes:"votes", rent:"Location ou achat",
  },
};

export function LocalCountry({region, labels}: Pick<ComponentProps<typeof CountrySwitch>, "region" | "labels">) {
  const router = useRouter();
  const {status} = useSession();
  const [premium, setPremium] = useState(false);
  useEffect(() => {
    if (status !== "authenticated") return;
    const controller = new AbortController();
    fetch("/api/premium",{signal:controller.signal}).then(r => r.json()).then(data => setPremium(!!data.isPremium)).catch(() => {});
    return () => controller.abort();
  }, [status]);
  return <CountrySwitch region={region} labels={labels} isPremium={status === "authenticated" && premium} onChange={() => router.refresh()} />;
}

const button = "rounded-xl bg-purple-700 px-4 py-3 font-bold text-white hover:bg-purple-600 disabled:opacity-50";

export function LocalPicker({lang, country, details}: {lang:Translation; country:string; details:string}) {
  const t = labels[lang];
  const [query, setQuery] = useState("");
  const [age, setAge] = useState("");
  const [picks, setPicks] = useState<Movie[]>([]);
  const [matches, setMatches] = useState<Movie[]>([]);
  const [results, setResults] = useState<{country:string; movies:RankedMovie[]}>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run(generate:boolean) {
    if (busy || (generate ? picks.length < 3 : !query.trim())) return;
    setBusy(true);
    setMessage("");
    setMatches([]);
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
      else if (generate) setResults({country,movies});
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
  </div>;

  return <fieldset disabled={busy} className="mt-6 min-w-0 space-y-4 rounded-2xl border border-gray-700 bg-gray-900 p-4 sm:p-6">
    <label className="flex flex-wrap items-center gap-2">{t.age}
      <select className="rounded-lg bg-gray-800 p-2" value={age} onChange={e=>{setAge(e.target.value);setMatches([]);setMessage("");}}>
        <option value="">{t.any}</option>
        {["G","PG","PG-13","R"].map(a=><option key={a}>{a}</option>)}
      </select>
    </label>
    <form className="flex gap-2" onSubmit={e=>{e.preventDefault();run(false);}}>
      <input className="min-w-0 flex-1 rounded-xl bg-gray-800 px-3" type="search" dir="auto" required
        value={query} placeholder={t.search} aria-label={t.search} onChange={e=>setQuery(e.target.value)} />
      <button className={button}>{t.go}</button>
    </form>
    <div role="status">{busy ? t.waiting : message}</div>
    {matches.map(m=><button key={m.id} disabled={picks.length>=5 || picks.some(p=>p.id===m.id)}
      className="block w-full rounded-xl bg-gray-800 p-2 text-start hover:bg-purple-900 disabled:opacity-40"
      onClick={()=>{setPicks([...picks,m]);setQuery("");setMatches([]);}}>
      <bdi>{m.title}</bdi> · {m.release_date?.slice(0,4)} {m.certification}
    </button>)}
    <div className="flex flex-wrap gap-2">{picks.map(m=>
      <button className="rounded-xl bg-gray-700 p-2" key={m.id} aria-label={t.remove+" "+m.title}
        onClick={()=>setPicks(picks.filter(p=>p.id!==m.id))}><bdi>{m.title}</bdi> ×</button>)}</div>
    <button className={button} onClick={()=>run(true)} disabled={picks.length<3}>{t.find} · {picks.length < 3 ? picks.length + "/3" : picks.length}</button>
  </fieldset>;
}
