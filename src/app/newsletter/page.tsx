import Link from "next/link";
import { revalidatePath } from "next/cache";
import { auth, signIn } from "@/auth";
import db, { initDB } from "@/lib/db";
import { getOrCreateFamily, isAdminEmail } from "@/lib/session";
import { editions, eligibleSubscribers } from "@/lib/newsletter";
import SiteFooter from "@/components/SiteFooter";

export const metadata = { title: "Movie Picks by Email", robots: { index: false } };

async function preference(enabled: boolean) {
  "use server";
  const user = (await auth())?.user;
  const email = user?.email?.trim().toLowerCase();
  if (!user?.id || !email) throw new Error("Please sign in again.");
  if (enabled) {
    await getOrCreateFamily();
    await db.execute({
      sql: `INSERT INTO newsletter_subscriptions (email, token) VALUES (?, ?)
            ON CONFLICT(email) DO UPDATE SET subscribed_at = CURRENT_TIMESTAMP,
              unsubscribed_at = NULL, token = excluded.token
            WHERE newsletter_subscriptions.unsubscribed_at IS NOT NULL`,
      args: [email, crypto.randomUUID()],
    });
  } else {
    await db.execute({
      sql: "UPDATE newsletter_subscriptions SET unsubscribed_at = CURRENT_TIMESTAMP WHERE email = ? AND unsubscribed_at IS NULL",
      args: [email],
    });
  }
  revalidatePath("/newsletter");
}

async function NewsletterAdmin() {
  const audience = await db.execute(`SELECT count(*) AS n FROM (${eligibleSubscribers})`);
  const counts = await db.execute("SELECT edition, count(*) AS n FROM newsletter_deliveries GROUP BY edition");
  return (
    <section className="mt-10 space-y-4 border-t border-gray-700 pt-6">
      <h2 className="text-xl font-bold">Admin · {Number(audience.rows[0].n)} eligible subscribers</h2>
      {editions.map((edition) => (
        <details key={edition.date} className="rounded-xl bg-gray-900 p-4">
          <summary className="cursor-pointer">
            {edition.date} · 10 a.m. Eastern · {Number(counts.rows.find((row) => row.edition === edition.date)?.n ?? 0)} accepted by Resend
            <strong className="mt-2 block">{edition.subject}</strong>
          </summary>
          <p className="my-4">{edition.intro}</p>
          {edition.picks.map((pick) => (
            <div key={pick.id} className="mb-4">
              <Link href={`/movies/${pick.id}`} className="text-purple-300 underline">{pick.title}</Link> · {pick.facts}
              <p className="text-gray-300">{pick.note}</p>
            </div>
          ))}
          <Link className="text-purple-300 underline" href={edition.path}>{edition.action}</Link>
        </details>
      ))}
    </section>
  );
}

export default async function NewsletterPage() {
  const user = (await auth())?.user;
  const email = user?.email?.trim().toLowerCase();
  let subscribed = false;
  if (email) {
    await initDB();
    const result = await db.execute({
      sql: "SELECT 1 FROM newsletter_subscriptions WHERE email = ? AND unsubscribed_at IS NULL",
      args: [email],
    });
    subscribed = result.rows.length > 0;
  }
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <main className="mx-auto max-w-2xl px-5 py-12">
        <Link href="/" className="font-bold text-purple-300">Next Movie</Link>
        <h1 className="mt-8 text-3xl font-bold">Movie picks by email</h1>
        <p className="my-5 text-gray-300">Get occasional emails from Next Movie with new releases, holiday favorites and ideas for family movie night. Unsubscribe anytime.</p>
        {email ? (
          <form action={preference.bind(null, !subscribed)}>
            <p className="mb-4 break-words">{subscribed ? "Subscribed" : "Email"} · {email}</p>
            <button className="rounded-xl bg-purple-700 px-5 py-3 font-semibold">{subscribed ? "Unsubscribe" : "Subscribe to movie picks"}</button>
          </form>
        ) : user ? <p>Sign in with an account that provides an email address.</p> : (
          <form action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/newsletter" });
          }}>
            <button className="rounded-xl bg-purple-700 px-5 py-3 font-semibold">Sign in with Google to manage emails</button>
          </form>
        )}
        {isAdminEmail(email) && <NewsletterAdmin />}
      </main>
      <SiteFooter />
    </div>
  );
}
