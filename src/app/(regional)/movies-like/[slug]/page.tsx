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

// Group by the reason someone might want another film, independent of release date.
const collections = [
  ["Family comedies with clever escapes", "home-alone", "paddington", "zootopia", "toy-story", "ratatouille"],
  ["Family stories about finding your place", "coco", "encanto", "luca", "moana", "how-to-train-your-dragon"],
  ["Strange worlds and unlikely friendships", "spirited-away", "the-nightmare-before-christmas", "wall-e", "luca"],
  ["Secrets, class and divided loyalties", "parasite", "a-separation", "knives-out", "the-dark-knight"],
  ["Big questions about time and memory", "interstellar", "arrival", "inception", "back-to-the-future", "the-truman-show"],
  ["Epic conflicts and difficult choices", "dune", "the-dark-knight", "interstellar"],
];

export default async function SimilarMovieGuide({ params }: Props) {
  const { seed, picks, intro, slug } = getGuide((await params).slug);
  const title = `Movies like ${films[seed].title}`;
  const [theme, ...others] = collections.find(([, ...titles]) => titles.includes(slug)) ?? [];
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
        {slug === "home-alone" && (
          <section className="mt-6 rounded-2xl bg-gray-900 p-5">
            <h2 className="text-lg font-bold">Which one should we watch with younger kids?</h2>
            <p className="mt-2 leading-relaxed text-gray-200">
              If the burglars at the window were too scary, start with George of the Jungle. The audience
              can see the collision coming, and George usually gets right back up. If the kids loved
              predicting Kevin’s next move, try Paddington 2 and ask them to spot the landmarks in the
              pop-up book before the chase begins.
            </p>
          </section>
        )}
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
        {theme && (
          <section className="mt-10 border-t border-gray-800 pt-6">
            <h2 className="text-xl font-bold">{theme}</h2>
            <ul className="mt-3 space-y-3">
              {others.filter(key => key !== slug).map(key => (
                <li key={key}><Link className="text-purple-300 underline underline-offset-4" href={`/movies-like/${key}`}>
                  Movies like {films[getGuide(key).seed].title}
                </Link></li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
