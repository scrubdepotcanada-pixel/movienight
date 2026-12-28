/* eslint-disable @next/next/no-html-link-for-pages -- Links between locales must reload the document to reset HTML language and direction. */
import LocalApp from "@/components/LocalApp";
import DataAttribution from "@/components/DataAttribution";
import { persianGuides, guidePathFa } from "@/lib/persian-guides";
import { farhadiPath, farhadiTitles } from "@/lib/farhadi";
import { iranCopy } from "@/lib/iranian-cinema";
import { notFound } from "next/navigation";
import Image from "next/image";
import { LanguageMenu, PremiumLink } from "@/components/LanguageSwitch";
import { LocalCountry } from "@/components/LocalPicker";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { localPath, pilot, services, translated, genreNames } from "@/lib/locales";
import { guides, genreLabel, viewingTip } from "@/lib/movie-guides-i18n";
import { getGenreBySlug } from "@/lib/genres";
import { getProviderBySlug } from "@/lib/providers";
import { getWatchRegion } from "@/lib/server-watch-region";
import { loadBrowseMovies } from "@/lib/browse-movies";
import { posterUrl } from "@/lib/tmdb";

type Props = {params: Promise<{lang: string; parts?: string[]}>};

async function context({params}: Props) {
  const {lang, parts = []} = await params;
  const path = "/" + parts.join("/");
  if (!translated(lang) || !pilot.includes(path)) notFound();
  const t = guides[lang];
  const genre = parts[0] === "genres" && parts[1] ? getGenreBySlug(parts[1]) : undefined;
  const provider = parts[0] === "watch" && parts[1] ? getProviderBySlug(parts[1]) : undefined;
  const title = genre ? t.genreTitle.replace("%", genreLabel(genre.slug, lang))
    : provider ? t.serviceTitle.replace("%", provider.name)
    : path === "/faq" ? t.faq : path === "/genres" ? t.genres : path === "/watch" ? t.watch : t.home;
  const text = (genre || provider) ? viewingTip(parts[1],lang) : path === "/faq" ? t.questions[0][1] : parts[0] === "genres" ? t.byGenre : parts[0] === "watch" ? t.byService : t.intro;
  return {lang, path, t, genre, provider, title, text, href: localPath(lang, path)};
}

export async function generateMetadata(props: Props) {
  const {path, t, title, text, href} = await context(props);
  return pageMetadata({path: href, title: path === "/" ? t.title : title, description: path === "/" ? text : title + " " + text});
}

export default async function LocalPage(props: Props) {
  const {lang, path, t, genre, provider, title, text, href} = await context(props);
  const region = await getWatchRegion();
  const country = new Intl.DisplayNames([lang], {type:"region"}).of(region) || region;
  const home = localPath(lang, "/");
  const list = Boolean(genre || provider);
  const movies = list ? await loadBrowseMovies({
    watchRegion: region, genre: genre?.id, providerId: provider?.id,
  }, 12, genre?.slug === "family", lang) : [];
  const url = SITE_URL + href;
  const faq = path === "/faq" || path === "/";
  const graph = [
    {"@type": list ? "CollectionPage" : "WebPage", name: title, url, inLanguage: lang, description: text},
    ...(path === "/" ? [{"@type":"WebApplication", name:t.brand, url, inLanguage:lang, applicationCategory:"EntertainmentApplication",
      operatingSystem:"Web", offers:{"@type":"Offer", price:0, priceCurrency:"USD"}}] : []),
    ...(faq ? [{"@type":"FAQPage", inLanguage:lang, mainEntity:t.questions.map(([name,answer]) => ({
      "@type":"Question", name, acceptedAnswer:{"@type":"Answer", text:answer},
    }))}] : []),
    ...(movies.length ? [{"@type":"ItemList", name:title, itemListElement:movies.map((m,i) => ({
      "@type":"ListItem", position:i+1, item:{"@type":"Movie", name:m.title, image:posterUrl(m.poster_path),
        url:SITE_URL+"/movies/"+m.id, contentRating:m.certification, datePublished:m.release_date},
    }))}] : []),
  ];
  const chip = "rounded-xl bg-gray-900 border border-gray-700 px-4 py-2 hover:border-purple-400";
  return <main className="mx-auto w-full max-w-5xl px-5 pb-12 leading-relaxed">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({"@context":"https://schema.org","@graph":graph}).replace(/</g,"\\u003c")}} />
    {/* Like the app and the English site: one-row header with language and country dropdowns. */}
    <header className="flex items-center gap-2 border-b border-gray-800 py-3">
      <a href={home} className="min-w-0 truncate bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-xl font-bold text-transparent">{t.brand}</a>
      <div className="ms-auto flex shrink-0 items-center gap-2">
        <LanguageMenu label={({ fa: "زبان", es: "Idioma", fr: "Langue" } as const)[lang]} />
        <LocalCountry region={region} compact labels={{lang, country:t.country, auto:t.auto, more:t.more}} />
      </div>
    </header>
    {path === "/" && <div className="pt-6"><LocalApp lang={lang} country={country} details={t.details} /></div>}
    {/* The page's guide text stays for search engines, below the app on the home page. */}
    <section className={path === "/" ? "mt-10 border-t border-gray-800 pt-8" : "py-8"}>
      {path === "/" ? <h1 className="text-2xl font-bold leading-snug">{title}</h1>
        : <h1 className="text-3xl font-bold leading-snug sm:text-4xl">{title}</h1>}
      <p className="mt-3 max-w-2xl text-lg text-gray-300">{text}</p>
      {list && <p className="mt-3 text-gray-300">{movies.length ? t.list.replace("%",country) : country + " · " + t.none}</p>}
      {path !== "/" && <a className="mt-5 inline-block rounded-full bg-purple-700 px-5 py-2.5 font-bold hover:bg-purple-600" href={home}>{t.picker}</a>}
    </section>
    <a className="mb-5 block text-lg font-semibold text-purple-200 underline" href={home+"/iranian-movies"}>{iranCopy[lang].link}</a>
    {lang === "fa" && persianGuides.filter(g => path === "/" || g.genres.some(genre => path === "/genres/" + genre))
      .map(g => <a className="mb-4 block leading-8 text-purple-200 underline" key={g.slug} href={guidePathFa(g.slug)}>{g.title}</a>)}
    {["/", "/genres/drama", "/genres/mystery"].includes(path) &&
      <a className="mb-5 block text-lg font-semibold text-purple-200 underline" href={home + farhadiPath}>{farhadiTitles[lang]}</a>}
    {lang === "fa" && ["/", "/genres", "/genres/family", "/genres/comedy", "/genres/animation"].includes(path) && (
      <a className="mb-6 block rounded-xl border border-purple-800 bg-purple-950/40 p-5 text-purple-200 hover:underline" href="/fa/family-movie-night">
        امشب با خانواده چه فیلمی ببینیم؟ پنج پیشنهاد با زمان فیلم و راهنمای والدین
      </a>
    )}
    {list && <ol className="grid gap-4 md:grid-cols-2">
      {movies.map(m => <li key={m.id}>
        <a href={"/movies/"+m.id} className="flex h-full items-start gap-4 rounded-2xl border border-gray-800 bg-gray-900 p-3 hover:border-purple-400">
          <Image className="w-1/3 rounded-lg" width={160} height={240} src={posterUrl(m.poster_path)} alt="" />
          <div className="min-w-0">
            <h2 className="text-xl font-semibold"><bdi>{m.title}</bdi></h2>
            <p dir="ltr" className="text-sm text-amber-300">{m.release_date.slice(0,4)} · {m.certification} · ★ {m.vote_average.toFixed(1)}</p>
            <p className="my-2 line-clamp-4 text-sm text-gray-300">{m.overview}</p>
            <p className="text-sm"><bdi>{m.providers.join(" · ")}</bdi></p>
            <span className="text-sm text-purple-300">{t.details}</span>
          </div>
        </a>
      </li>)}
    </ol>}
    {faq && <section className="space-y-4">
      {path === "/" && <h2 className="text-2xl font-bold"><a href={home+"/faq"}>{t.faq}</a></h2>}
      {t.questions.map(([q,a]) => <div key={q}>
        <h3 className="text-lg font-semibold">{q}</h3><p className="text-gray-300">{a}</p>
      </div>)}
    </section>}
    <nav className="mt-8 space-y-4 border-t border-gray-800 pt-6">
      <a className="text-xl font-semibold" href={home+"/genres"}>{t.genres}</a>
      <div className="flex flex-wrap gap-2">{Object.keys(genreNames).map(slug =>
        <a className={chip} key={slug} href={home+"/genres/"+slug}>{genreLabel(slug,lang)}</a>)}</div>
      <a className="text-xl font-semibold" href={home+"/watch"}>{t.watch}</a>
      <div className="flex flex-wrap gap-2">{services.map(slug =>
        <a className={chip} key={slug} href={home+"/watch/"+slug}>{getProviderBySlug(slug)?.name}</a>)}</div>
    </nav>
    <footer className="mt-8 flex flex-wrap gap-5 text-sm text-purple-200">
      <a href={home+"/faq"}>{t.faq}</a><a href="/">{t.advanced}</a><PremiumLink lang={lang} />
      <a href="/privacy">Privacy (EN)</a><a href="/terms">Terms (EN)</a>
    </footer>
    <div dir="ltr" lang="en"><DataAttribution className="mt-6" /></div>
  </main>;
}
