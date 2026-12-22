/* eslint-disable @next/next/no-html-link-for-pages -- English movie pages need a new document to reset language and direction. */
import Image from "next/image";
import { notFound } from "next/navigation";
import LanguageSwitch from "@/components/LanguageSwitch";
import { farhadiCopy, farhadiPath, farhadiTitles } from "@/lib/farhadi";
import { iranCopy } from "@/lib/iranian-cinema";
import { localPath, translated } from "@/lib/locales";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { films, guides } from "@/lib/similar-movies";
import { posterUrl } from "@/lib/tmdb";

type Props = { params: Promise<{ lang: string }> };
const guide = guides.find(g => g.seed === 60243)!;

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  if (!translated(lang)) notFound();
  return pageMetadata({ path: localPath(lang, farhadiPath), title: farhadiTitles[lang],
    description: farhadiCopy[lang].intro, image: posterUrl(films[guide.seed].poster, "w500") });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!translated(lang)) notFound();
  const copy = farhadiCopy[lang];
  const number = (n: number) => n.toLocaleString(lang, { useGrouping: false });
  const picks = guide.picks.map(({ id }) => {
    const [name, description] = copy.films[id];
    return { ...films[id], name, description, href: "/movies/" + id };
  });
  const graph = [
    { "@type": "ItemList", name: farhadiTitles[lang], url: SITE_URL + localPath(lang, farhadiPath),
      itemListElement: picks.map((film, index) => ({
        "@type": "ListItem", position: index + 1, item: {
          "@type": "Movie", name: film.name, alternateName: film.title, description: film.description,
          image: posterUrl(film.poster, "w500"), url: SITE_URL + film.href, duration: `PT${film.minutes}M`,
          director: { "@type": "Person", name: "Asghar Farhadi" },
        },
      })) },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: [{ "@type": "Question", name: copy.question,
      acceptedAnswer: { "@type": "Answer", text: copy.answer } }] },
  ];
  return <main className="mx-auto max-w-3xl px-5 pb-14 text-gray-100">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html:
      JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 py-4">
      <a className="text-xl font-bold text-fuchsia-300" href={localPath(lang, "/")}>{lang === "fa" ? "نکست مووی" : "Next Movie"}</a>
      <LanguageSwitch />
    </header>
    <h1 className="mt-9 text-3xl font-bold leading-snug sm:text-4xl">{farhadiTitles[lang]}</h1>
    <p className="mt-4 text-lg leading-8">{copy.intro}</p>
    <ol className="my-7 space-y-5">{picks.map(film => (
      <li key={film.href} className="rounded-2xl border border-gray-800 bg-gray-900 p-4 sm:p-6">
        <a href={film.href} className="flex items-center gap-4">
          <Image src={posterUrl(film.poster)} unoptimized width={100} height={150} alt="" className="w-20 rounded-lg" />
          <div>
            <h2 className="text-xl font-bold text-purple-200 underline underline-offset-4">{film.name}</h2>
            <bdi lang="en" className="text-gray-300">{film.title}</bdi>
            <p className="text-sm text-amber-200">{number(film.year)} · {number(film.minutes)} {copy.minutes}</p>
          </div>
        </a>
        <p className="mt-4 leading-8">{film.description}</p>
      </li>
    ))}</ol>
    <h2 className="text-xl font-semibold">{copy.question}</h2>
    <p className="mb-6 mt-2 leading-8">{copy.answer}</p>
    <a className="text-purple-200 underline" href={localPath(lang, "/iranian-movies")}>{iranCopy[lang].link}</a>
  </main>;
}
