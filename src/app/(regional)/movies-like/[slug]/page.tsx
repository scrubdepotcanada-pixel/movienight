import LanguageSwitch from "@/components/LanguageSwitch";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import BrowseHeader from "@/components/BrowseHeader";
import SiteFooter from "@/components/SiteFooter";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { films, guides } from "@/lib/similar-movies";
import { posterUrl } from "@/lib/tmdb";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return guides.map(({ slug }) => ({ slug }));
}

function getGuide(slug: string) {
  const guide = guides.find((entry) => entry.slug === slug);
  if (!guide) notFound();
  return guide;
}

export async function generateMetadata({ params }: Props) {
  const guide = getGuide((await params).slug);
  return pageMetadata({
    path: `/movies-like/${guide.slug}`,
    title: `4 Movies Like ${films[guide.seed].title} to Watch Next`,
    description: guide.intro,
    image: posterUrl(films[guide.seed].poster, "w500"),
  });
}

export default async function SimilarMovieGuide({ params }: Props) {
  const { seed, picks, intro, slug } = getGuide((await params).slug);
  const title = `Movies like ${films[seed].title}`;
  const picker = `/?movie=${seed}`;
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Movies like", item: `${SITE_URL}/movies-like` },
          { "@type": "ListItem", position: 2, name: title, item: `${SITE_URL}/movies-like/${slug}` },
        ],
      },
      {
        "@type": "ItemList",
        name: title,
        itemListElement: picks.map(({ id, reason }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "Movie",
            name: films[id].title,
            url: `${SITE_URL}/movies/${id}`,
            image: posterUrl(films[id].poster, "w500"),
            duration: `PT${films[id].minutes}M`,
            contentRating: films[id].rating,
            description: reason,
          },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <BrowseHeader pickerHref={picker} />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/movies-like" className="text-sm text-purple-300 hover:underline">← All similar movie guides</Link>
        {seed === 60243 && <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Link href="/iranian-movies" className="text-purple-200 underline">Explore Iranian cinema</Link>
          <LanguageSwitch />
        </div>}
        <h1 className="mt-5 text-3xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-gray-200">{intro}</p>
        <p className="mt-3 text-sm text-gray-400">Ratings are for the US. Open a title to check streaming and rental options in your selected country.</p>
        <Link href={`/movies/${seed}`} className="mt-3 inline-block text-purple-300 underline">
          Where to watch {films[seed].title} ({films[seed].year})
        </Link>
        <ul className="mt-7 divide-y divide-gray-800 border-y border-gray-800">
          {picks.map(({ id, label, reason }) => {
            const film = films[id];
            return (
              <li key={id} className="py-6">
                <Link href={`/movies/${id}`} className="group grid grid-cols-[5rem_1fr] gap-x-4 gap-y-3 sm:grid-cols-[8rem_1fr] sm:gap-x-6">
                  <Image src={posterUrl(film.poster)} alt="" width={128} height={192}
                    className="rounded-lg sm:row-span-3" unoptimized />
                  <div>
                    <p className="text-sm font-semibold text-purple-300">{label}</p>
                    <h2 className="my-1 text-xl font-bold group-hover:underline">{film.title}</h2>
                    <p className="text-sm text-gray-300">{film.year} · {film.rating} · {film.minutes} min</p>
                  </div>
                  <p className="col-span-full leading-relaxed text-gray-200 sm:col-span-1">{reason}</p>
                  <span className="col-span-full text-sm font-semibold text-purple-300 sm:col-span-1">Where to watch →</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <h2 className="mt-9 text-xl font-bold">Want picks tailored to your taste?</h2>
        <p className="mt-2 text-gray-300">Start with {films[seed].title} and add two more favorites. Choose a rating limit for your group.</p>
        <Link className="mt-4 inline-block rounded-xl bg-purple-700 px-5 py-3 font-semibold hover:bg-purple-600" href={picker}>
          Use {films[seed].title} as my first pick
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
