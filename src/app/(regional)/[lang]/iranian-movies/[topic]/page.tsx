import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { persianGuides, guidePathFa } from "@/lib/persian-guides";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { posterUrl } from "@/lib/tmdb";

type Props = { params: Promise<{ lang: string; topic: string }> };

async function resolveGuide({ params }: Props) {
  const { lang, topic } = await params;
  const guide = persianGuides.find(g => g.slug === topic);
  if (lang !== "fa" || !guide) notFound();
  return guide;
}

export async function generateMetadata(props: Props) {
  const guide = await resolveGuide(props);
  return pageMetadata({ path: guidePathFa(guide.slug), title: guide.title, description: guide.intro,
    image: posterUrl(guide.picks[0][5], "w500") });
}

const number = new Intl.NumberFormat("fa", { useGrouping: false });

export default async function Page(props: Props) {
  const guide = await resolveGuide(props);
  const movies = guide.picks.map(([id, name, english, year, minutes, poster, note]) =>
    ({ href: "/movies/" + id, name, english, year, minutes, poster, note }));
  const graph = [
    { "@type": "ItemList", name: guide.title, url: SITE_URL + guidePathFa(guide.slug),
      itemListElement: movies.map((m, i) => ({
        "@type": "ListItem", position: i + 1, item: {
          "@type": "Movie", name: m.name, alternateName: m.english, inLanguage: "fa",
          description: m.note, url: SITE_URL + m.href, image: posterUrl(m.poster, "w500"),
          duration: `PT${m.minutes}M`,
        },
      })) },
    { "@type": "FAQPage", inLanguage: "fa", mainEntity: [{ "@type": "Question", name: guide.question,
      acceptedAnswer: { "@type": "Answer", text: guide.answer } }] },
  ];
  return <main className="mx-auto max-w-3xl px-5 pb-16 text-gray-100">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html:
      JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <nav className="flex flex-wrap items-center gap-4 border-b border-gray-800 py-5">
      <Link className="text-xl font-bold text-fuchsia-300" href="/fa">نکست مووی</Link>
      <Link className="text-purple-200 underline" href="/fa/iranian-movies">سینمای ایران</Link>
    </nav>
    <h1 className="mt-8 text-3xl font-bold leading-relaxed">{guide.title}</h1>
    <p className="mt-3 text-lg leading-9">{guide.intro}</p>
    <p className="mt-3 text-sm leading-7 text-gray-300">برای بررسی امکان تماشا در کشور خود، عنوان فیلم را باز کنید. صفحهٔ فیلم به انگلیسی است.</p>
    <ol className="my-7 space-y-5">{movies.map((m, index) => (
      <li key={m.href} className="rounded-2xl border border-gray-800 bg-gray-900 p-4 sm:p-6">
        <a href={m.href} hrefLang="en" className="flex items-center gap-4">
          <Image loading={index === 0 ? "eager" : "lazy"} src={posterUrl(m.poster)} unoptimized width={100} height={150} alt="" className="w-20 rounded-lg" />
          <div>
            <h2 className="text-xl font-bold leading-9 text-purple-200 underline underline-offset-4">{m.name}</h2>
            <bdi lang="en" className="text-gray-300">{m.english}</bdi>
            <p className="mt-1 text-sm text-amber-200">{number.format(m.year)} · {number.format(m.minutes)} دقیقه</p>
          </div>
        </a>
        <p className="mt-4 leading-8">{m.note}</p>
      </li>
    ))}</ol>
    <h2 className="text-xl font-semibold leading-9">{guide.question}</h2>
    <p className="mb-6 mt-2 leading-8">{guide.answer}</p>
    <nav className="grid gap-4 leading-8 text-purple-200 underline">
      {persianGuides.filter(g => g !== guide).map(g => <Link key={g.slug} href={guidePathFa(g.slug)}>{g.title}</Link>)}
      {guide.slug === "family" ? <Link href="/fa/family-movie-night">برای شب خانوادگی چه فیلم خارجی ببینیم؟</Link>
        : <Link href="/fa/movies-like/a-separation">فیلم‌های شبیه جدایی نادر از سیمین</Link>}
    </nav>
  </main>;
}
