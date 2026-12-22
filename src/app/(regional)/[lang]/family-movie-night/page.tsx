/* eslint-disable @next/next/no-html-link-for-pages -- Reload the document when switching from Persian to English. */
import Image from "next/image";
import { notFound } from "next/navigation";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { films } from "@/lib/similar-movies";
import { posterUrl } from "@/lib/tmdb";

const title = "امشب با خانواده چه فیلمی ببینیم؟ ۵ پیشنهاد برای سلیقه‌های مختلف";
const description = "از بچه‌های آسمان تا پدینگتون، پنج فیلم خانوادگی را از نظر مدت زمان، حال‌وهوا و صحنه‌هایی که شاید بچه‌ها را بترساند مقایسه کنید.";
const picks = [
  { id: 21334, name: "بچه‌های آسمان", mood: "برای یک شب آرام با فیلم ایرانی",
    note: "علی کفش‌های خواهرش زهرا را گم می‌کند و حالا باید با یک جفت کتانی هر دو به مدرسه برسند. تماشای مسابقهٔ دو وقتی هیجان‌انگیزتر می‌شود که بچه‌ها بفهمند چرا علی می‌خواهد سوم شود. نگرانی از فقر و تنبیه ممکن است برای بعضی بچه‌ها سنگین باشد." },
  { id: 8392, name: "همسایهٔ من توتورو", mood: "برای بچه‌هایی که قصه‌های آرام دوست دارند",
    note: "دو خواهر در نزدیکی خانهٔ تازه‌شان با موجودی جنگلی آشنا می‌شوند. صحنهٔ انتظار زیر باران کنار ایستگاه اتوبوس را از دست ندهید. اگر بیماری مادر یا گم شدن کودک برای فرزندتان نگران‌کننده است، پیش از تماشا پایان داستان را برایش توضیح دهید." },
  { id: 116149, name: "پدینگتون", mood: "برای خندیدن کنار هم",
    note: "یک خرس مؤدب می‌خواهد از حمام خانه‌ای در لندن استفاده کند و خیلی زود همه‌چیز زیر آب می‌رود. شوخی‌های تصویری برای بچه‌ها هم قابل فهم است. تعقیب خرس در موزه ممکن است برای خردسالان ترسناک باشد." },
  { id: 862, name: "داستان اسباب‌بازی", mood: "برای وقتی که کمتر از یک ساعت و نیم وقت دارید",
    note: "وودی نگران است با آمدن باز لایت‌یر جایگاهش را از دست بدهد. اگر بچه‌ها بر سر اسباب‌بازی یا توجه بزرگ‌ترها رقابت می‌کنند، بعد از فیلم از آن‌ها بپرسید وودی از چه لحظه‌ای دوست خوبی شد. اسباب‌بازی‌های اتاق سید کمی ترسناک‌اند." },
  { id: 9502, name: "پاندای کونگ‌فوکار", mood: "برای طرفداران اکشن و کمدی",
    note: "پو عاشق کونگ‌فو است، اما تمرین‌های معمول برایش جواب نمی‌دهد. مسابقهٔ او و استادش بر سر آخرین لقمه از بامزه‌ترین بخش‌های فیلم است. برای بچه‌هایی که از مبارزه و صدای بلند خوششان نمی‌آید، توتورو انتخاب آرام‌تری است." },
];

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  if ((await params).lang !== "fa") notFound();
  return pageMetadata({ path: "/fa/family-movie-night", title, description });
}

export default async function PersianFamilyGuide({ params }: Props) {
  if ((await params).lang !== "fa") notFound();
  const list = {
    "@context": "https://schema.org", "@type": "ItemList", name: title, inLanguage: "fa",
    itemListElement: picks.map(({ id, name, note }, i) => ({
      "@type": "ListItem", position: i + 1,
      item: { "@type": "Movie", name, alternateName: films[id].title, description: note,
        duration: `PT${films[id].minutes}M`, image: posterUrl(films[id].poster), url: SITE_URL + "/movies/" + id },
    })),
  };
  return <main className="mx-auto max-w-3xl px-5 py-10 leading-8 text-gray-100">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(list).replace(/</g, "\\u003c") }} />
    <a href="/fa" className="font-bold text-fuchsia-300">نکست مووی</a>
    <h1 className="my-5 text-3xl font-bold leading-relaxed">{title}</h1>
    <p>اگر فیلم فارسی می‌خواهید، «بچه‌های آسمان» را ببینید. برای خنده «پدینگتون» و برای یک شب کوتاه «داستان اسباب‌بازی» را پیشنهاد می‌کنیم. زمان فیلم‌ها با تیتراژ حساب شده است.</p>
    <ol className="divide-y divide-gray-800">{picks.map(({ id, name, mood, note }) => {
      const film = films[id];
      return <li key={id} className="py-6">
        <a href={`/movies/${id}`} className="flex items-center gap-4">
          <Image src={posterUrl(film.poster)} width={84} height={126} alt="" unoptimized className="rounded-lg" />
          <div>
            <h2 className="text-xl font-bold text-purple-300 underline">{name}</h2>
            <p>{mood}</p>
            <p dir="ltr" className="text-right text-sm text-gray-300">{film.title} ({film.year})</p>
            <p>{film.minutes.toLocaleString("fa")} دقیقه · {film.rating === "NR" ? "رده‌بندی در دسترس نیست" : <bdi>{film.rating}</bdi>}</p>
          </div>
        </a>
        <p className="mt-3">{note}</p>
      </li>;
    })}</ol>
    <h2 className="text-xl font-bold">از کجا بفهمیم فیلم دوبلهٔ فارسی دارد؟</h2>
    <p className="my-3">روی نام فیلم بزنید تا سرویس‌های پخش در کشور انتخابی‌تان را ببینید. پیش از خرید یا اجاره، زبان صدا و زیرنویس را در خود سرویس بررسی کنید. فارسی بودن این راهنما به معنی وجود دوبلهٔ فارسی نیست. رده‌بندی‌ها مربوط به آمریکا هستند.</p>
    <a className="mb-4 block text-purple-300 underline" href="/fa/iranian-movies/family">فیلم‌های ایرانی خانوادگی زیر ۹۰ دقیقه</a>
    <a className="mb-4 block text-purple-300 underline" href="/fa/iranian-movies">پنج فیلم ایرانی برای سلیقه‌های مختلف</a>
    <a href="/fa/genres/family" className="text-purple-300 underline">فیلم‌های خانوادگی بیشتری ببینید</a>
  </main>;
}
