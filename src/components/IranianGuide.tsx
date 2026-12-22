/* eslint-disable @next/next/no-html-link-for-pages -- Movie details use the English layout. Reload to reset language and direction. */
import { persianGuides, guidePathFa } from "@/lib/persian-guides";
import { farhadiPath, farhadiTitles } from "@/lib/farhadi";
import Image from "next/image";
import LanguageSwitch from "./LanguageSwitch";
import { iranCopy, iranianFilms } from "@/lib/iranian-cinema";
import { localPath, type Language } from "@/lib/locales";
import { SITE_URL, pageMetadata } from "@/lib/seo";
import { posterUrl } from "@/lib/tmdb";

export function iranMetadata(lang: Language) {
  const t = iranCopy[lang];
  return pageMetadata({ path: localPath(lang, "/iranian-movies"), title: t.title, description: t.intro,
    image: posterUrl(iranianFilms[0].poster, "w500") });
}

export default function IranianGuide({ lang }: { lang: Language }) {
  const t = iranCopy[lang];
  const questions = [[t.q, t.a], [t.where, t.answer]];
  const graph = [
    { "@type": "ItemList", name: t.title, description: t.intro,
      url: SITE_URL + localPath(lang, "/iranian-movies"),
      itemListElement: iranianFilms.map((f, index) => ({
        "@type": "ListItem", position: index + 1, item: {
          "@type": "Movie", name: f.name[lang], alternateName: lang === "fa" ? f.name.en : f.name.fa,
          inLanguage: "fa", countryOfOrigin: { "@type": "Country", name: "Iran" },
          url: SITE_URL + "/movies/" + f.id, description: f.note[lang], duration: `PT${f.minutes}M`,
          image: posterUrl(f.poster, "w500"),
        },
      })),
    },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: questions.map(([name, text]) => ({
      "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
    })) },
  ];
  const number = (n: number) => n.toLocaleString(lang, { useGrouping: false });
  return <main className="mx-auto max-w-3xl px-5 pb-14 text-gray-100">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html:
      JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 py-4">
      <a className="text-xl font-bold text-fuchsia-300" href={localPath(lang, "/")}>{lang === "fa" ? "نکست مووی" : "Next Movie"}</a>
      <LanguageSwitch />
    </header>
    <h1 className="mt-9 text-3xl font-bold leading-snug sm:text-4xl">{t.title}</h1>
    <h2 className="mt-6 text-xl font-semibold">{t.link}</h2>
    <p className="mt-2 leading-8 text-gray-200">{t.intro}</p>
    <ol className="my-7 space-y-4">{iranianFilms.map(f => (
      <li className="rounded-2xl border border-gray-800 bg-gray-900/70 p-4 sm:p-6" key={f.id}>
        <div className="flex items-center gap-4 sm:gap-6">
          <Image src={posterUrl(f.poster)} unoptimized width={100} height={150} alt="" className="w-20 rounded-lg sm:w-24" />
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-relaxed"><a href={`/movies/${f.id}`} className="text-purple-200 underline underline-offset-4">{f.name[lang]}</a></h2>
            <bdi lang={lang === "fa" ? "en" : "fa"} className="text-gray-300">{lang === "fa" ? f.name.en : f.name.fa}</bdi>
            <p className="mt-1 text-sm text-amber-200">{number(f.year)} · {number(f.minutes)} {t.minutes}</p>
          </div>
        </div>
        <p className="mt-4 leading-8 text-gray-200">{f.note[lang]}</p>
      </li>
    ))}</ol>
    {questions.map(([q, a]) => <section key={q} className="mb-6">
      <h2 className="text-xl font-semibold">{q}</h2><p className="mt-2 leading-8 text-gray-300">{a}</p>
    </section>)}
    <nav className="flex flex-wrap gap-5 text-purple-300 underline">
      {lang === "fa" && persianGuides.map(g => <a key={g.slug} href={guidePathFa(g.slug)}>{g.title}</a>)}
      <a href={localPath(lang, farhadiPath)}>{farhadiTitles[lang]}</a>
      <a href={localPath(lang, "/")}>{t.back}</a>
      {lang === "fa" && <a href="/fa/family-movie-night">فیلم‌های خانوادگی برای امشب</a>}
    </nav>
  </main>;
}
