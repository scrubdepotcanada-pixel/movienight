import ContextPremium from "@/components/ContextPremium";
import SiteFooter from "@/components/SiteFooter";
import AdSlot from "@/components/AdSlot";
import { ADSENSE_CONTENT_SLOT } from "@/lib/web-ads";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BLOG_POSTS, getPostBySlug, formatDate, type BlogSection } from "@/lib/blog";

interface Props {
  params: Promise<{ slug: string }>;
}

// English editorial content is independent of visitor cookies and location.
export const dynamic = "force-static";

export async function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return {};

  return pageMetadata({ path: `/blog/${post.slug}`, title: post.title, description: post.description, image: post.image, publishedTime: post.date, modifiedTime: post.updated });
}

// List items follow a "Title (Year) — description" convention. When a link
// is provided for that item, only the title portion (before the dash)
// becomes a link, so it reads naturally instead of turning the whole
// sentence blue.
function ListItemContent({ item, href }: { item: string; href?: string | null }) {
  if (!href) return <>{item}</>;
  const separator = " — "; // " — "
  const dashIndex = item.indexOf(separator);
  if (dashIndex === -1) {
    return (
      <Link href={href} className="text-purple-400 hover:text-purple-300 transition-colors">
        {item}
      </Link>
    );
  }
  const title = item.slice(0, dashIndex);
  const rest = item.slice(dashIndex);
  return (
    <>
      <Link href={href} className="text-purple-400 hover:text-purple-300 font-medium transition-colors">
        {title}
      </Link>
      {rest}
    </>
  );
}

function RenderSection({ section }: { section: BlogSection }) {
  switch (section.type) {
    case "films":
      return (
        <table className="mb-6 w-full text-left text-sm leading-relaxed text-gray-200">
          <caption className="mb-2 text-left font-semibold text-white">{section.caption}</caption>
          <thead className="sr-only sm:not-sr-only">
            <tr className="text-purple-200">
              <th scope="col" className="py-2">Movie, US rating and runtime</th>
              <th scope="col" className="py-2">Why watch and what to expect</th>
            </tr>
          </thead>
          <tbody>
            {section.films.map(film => (
              <tr key={film.id} className="block border-t border-white/15 align-top sm:table-row">
                <th scope="row" className="block pt-4 font-normal sm:table-cell sm:w-2/5 sm:pb-4 sm:pe-5">
                  <Link href={`/movies/${film.id}`} className="font-semibold text-purple-200 underline underline-offset-4">
                    {film.title} ({film.year})
                  </Link>
                  <span className="block">{film.rating} · {film.minutes} min</span>
                  {film.service && <span className="block text-gray-300">{film.service}</span>}
                </th>
                <td className="block pb-4 pt-1 sm:table-cell sm:pt-4">{film.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "h2":
      return (
        <h2 className="text-2xl font-bold text-white mt-10 mb-4">
          {section.text}
        </h2>
      );
    case "h3":
      return section.href ? (
        <h3 className="text-lg font-bold mt-6 mb-2">
          <Link href={section.href} className="text-purple-400 hover:text-purple-300 transition-colors">
            {section.text} <span aria-hidden="true">→</span>
          </Link>
        </h3>
      ) : (
        <h3 className="text-lg font-bold text-white mt-6 mb-2">
          {section.text}
        </h3>
      );
    case "paragraph":
      return (
        <p className="text-gray-300 leading-relaxed mb-4">{section.text}</p>
      );
    case "ul":
      return (
        <ul className="list-disc list-inside space-y-2 mb-4 text-gray-300">
          {section.items?.map((item, i) => (
            <li key={i} className="leading-relaxed">
              <ListItemContent item={item} href={section.itemLinks?.[i]} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol className="list-decimal list-inside space-y-2 mb-4 text-gray-300">
          {section.items?.map((item, i) => (
            <li key={i} className="leading-relaxed">
              <ListItemContent item={item} href={section.itemLinks?.[i]} />
            </li>
          ))}
        </ol>
      );
    default:
      return null;
  }
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) notFound();

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    image: `${SITE_URL}${post.image}`,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    inLanguage: "en-US",
    author: {
      "@type": "Organization",
      name: "Next Movie",
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: "Next Movie",
      url: SITE_URL,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${SITE_URL}/blog/${post.slug}`,
    },
  };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Blog", item: `${SITE_URL}/blog` },
      { "@type": "ListItem", position: 2, name: post.title, item: `${SITE_URL}/blog/${post.slug}` },
    ],
  };

  const families = ["Family Movies", "Family Tips", "Parenting"];
  const relevance = (candidate: typeof post) => {
    if (candidate.category === post.category) return 2;
    if (families.includes(post.category) && families.includes(candidate.category)) return 1;
    return 0;
  };
  const otherPosts = BLOG_POSTS.filter(p => p.slug !== post.slug)
    .sort((a, b) => relevance(b) - relevance(a)).slice(0, 3);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-purple-950 text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([articleSchema, breadcrumbs]).replace(/</g, "\u003c") }}
      />

      {/* Header */}
      <header className="border-b border-gray-800/50 bg-gray-950/80 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Next Movie
            </span>
          </Link>
          <Link
            href="/?fresh=1"
            className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-5 py-2 text-sm font-bold transition-all"
          >
            Try It Free
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-12">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-8">
          <Link href="/blog" className="hover:text-gray-300 transition-colors">
            Blog
          </Link>
          <span>/</span>
          <span className="text-gray-400 truncate">{post.title}</span>
        </div>

        {/* Article header */}
        <div className="mb-10">
          <div className="mb-4">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-400 bg-purple-900/40 px-2 py-0.5 rounded-full">
              {post.category}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight mb-4">
            {post.title}
          </h1>
          <p className="text-gray-400 text-lg leading-relaxed mb-4">
            {post.description}
          </p>
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <time dateTime={post.updated ?? post.date}>{post.updated && "Updated "}{formatDate(post.updated ?? post.date)}</time>
            <span>&middot;</span>
            <span>{post.readTime}</span>
          </div>
        </div>

        {/* Hero image */}
        <div className="bg-gray-800/40 border border-gray-700/40 rounded-2xl flex items-center justify-center py-12 mb-10">
          <Image
            src={post.image}
            alt={post.imageAlt}
            width={200}
            height={200}
            className="object-contain drop-shadow-2xl"
            priority
          />
        </div>

        {/* Article body */}
        <article className="prose-invert max-w-none">
          {post.content.map((section, i) => (
            <RenderSection key={i} section={section} />
          ))}
          <AdSlot slot={ADSENSE_CONTENT_SLOT} className="mx-auto my-8 max-w-3xl" />
        </article>

        {/* CTA */}
        <div className="mt-12 bg-gradient-to-r from-purple-900/40 to-pink-900/40 border border-purple-700/30 rounded-2xl p-8 text-center">
          <p className="text-lg font-bold text-white mb-2">
            Ready to find your next movie?
          </p>
          <p className="text-gray-400 text-sm mb-6">
            Next Movie is free. AI-powered picks, mood search, and age-safe filters for the whole family.
          </p>
          <Link
            href={post.pickerHref ?? `/?mood=${encodeURIComponent(post.title)}&type=movie`}
            className="inline-block bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white rounded-xl px-8 py-3 font-bold transition-all shadow-md shadow-purple-900/30"
          >
            Get picks inspired by this guide
          </Link>
        </div>

        {/* More articles */}
        {otherPosts.length > 0 && (
          <section className="mt-14">
            <h2 className="text-xl font-bold text-white mb-6">More from the blog</h2>
            <div className="space-y-4">
              {otherPosts.map((p) => (
                <Link
                  key={p.slug}
                  href={`/blog/${p.slug}`}
                  className="group flex items-center gap-4 bg-gray-800/40 border border-gray-700/40 rounded-2xl p-4 hover:border-purple-600/40 transition-colors"
                >
                  <div className="w-14 h-14 flex-shrink-0 bg-gray-900/60 rounded-xl flex items-center justify-center">
                    <Image
                      src={p.image}
                      alt={p.imageAlt}
                      width={40}
                      height={40}
                      className="object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white group-hover:text-purple-300 transition-colors leading-snug line-clamp-2">
                      {p.title}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">{formatDate(p.date)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="text-center mt-10">
          <Link
            href="/blog"
            className="text-gray-500 hover:text-gray-300 text-sm transition-colors"
          >
            &larr; All articles
          </Link>
        </div>
        <ContextPremium placement="guide" message={/family|kids|children/.test(slug) ? "Give everyone their own age limit with unlimited family profiles." : "Find more picks by actor, director or language."} />
      </main>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}
