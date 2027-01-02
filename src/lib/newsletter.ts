import { createHash } from "node:crypto";

export const editions = [
  {
    date: "2026-12-18",
    subject: "The 5 best Christmas movies of all time, according to Next Movie",
    intro: "If we could keep just one Christmas movie, we’d pick It’s a Wonderful Life. But if the kids are already in pajamas and you have 90 minutes, go straight to the Muppets.",
    picks: [
      { id: 1585, title: "It’s a Wonderful Life", facts: "1946 · PG · 131 min", note: "For a quiet night with the grown-ups. George Bailey gets to see the difference one ordinary life makes. The story deals with despair before that unforgettable ending." },
      { id: 10437, title: "The Muppet Christmas Carol", facts: "1992 · G · 86 min", note: "For the whole couch. Michael Caine takes Scrooge completely seriously, even when a rat and a blue creature are narrating his life." },
      { id: 771, title: "Home Alone", facts: "1990 · PG · 103 min", note: "For the family that knows every trap by heart. This time, watch the neighbor. His story might be the part you remember on Christmas morning." },
      { id: 10719, title: "Elf", facts: "2003 · PG · 97 min", note: "For a room full of cousins. Give everyone one guess at which of Buddy’s four food groups they could actually live on." },
      { id: 508965, title: "Klaus", facts: "2019 · PG · 97 min", note: "For a new tradition. A postman with a quota to meet discovers how far one kind gesture can travel across a very divided town." },
    ],
    action: "Explore more Christmas classics",
    path: "/blog/best-classic-christmas-movies-golden-age",
  },
  {
    date: "2026-12-30",
    subject: "Our 5 best movies of 2026 for one last movie night",
    intro: "Our pick of the year is Project Hail Mary. Give it a long evening. If you want to finish before the kids’ bedtime, our shortest pick takes 98 minutes.",
    picks: [
      { id: 687163, title: "Project Hail Mary", facts: "PG-13 · 157 min", note: "For anyone who likes solving a mystery alongside the hero. A science teacher wakes up in space with a lot to figure out, starting with his own name." },
      { id: 1327819, title: "Hoppers", facts: "PG · 104 min", note: "For the animal lover in the house. A girl gets to explore the world through a robotic beaver and learns what the neighbors in the pond really think." },
      { id: 1084244, title: "Toy Story 5", facts: "PG · 102 min", note: "For anyone who grew up with Woody and Buzz. Bonnie gets a tablet, and the toys have to compete with a screen for her attention. A good excuse to put the phones away together." },
      { id: 1228710, title: "The Mandalorian and Grogu", facts: "PG-13 · 132 min", note: "For the Star Wars fan who came for the bounty hunting and stayed for the little green passenger. Pick this for a big adventure with a father and child at its heart." },
      { id: 1226863, title: "The Super Mario Galaxy Movie", facts: "PG · 98 min", note: "For a quick trip to another galaxy. See who can spot the most familiar details from the games before the credits roll." },
    ],
    action: "Find my next movie",
    path: "/",
  },
];

export type Edition = typeof editions[number];

export function recipientHash(email: string) {
  return createHash("sha256").update(email).digest("hex");
}

export const eligibleSubscribers = `
  SELECT s.email, s.token FROM newsletter_subscriptions s
  WHERE s.unsubscribed_at IS NULL AND EXISTS (
    SELECT 1 FROM families f WHERE f.google_id IS NOT NULL AND lower(trim(f.email)) = s.email
      AND COALESCE(f.suspected_bot, 0) = 0
  )`;

/**
 * Turn the weekly email on or off for a signed-in account's email (website and apps share this).
 * Turning it on (re)sets the streaming country to the one they're using now.
 */
export async function setWeeklyEmail(email: string, enabled: boolean, region: string) {
  const { default: db } = await import("./db");
  if (enabled) {
    await db.execute({
      sql: `INSERT INTO newsletter_subscriptions (email, token, region) VALUES (?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET region = excluded.region,
              subscribed_at = CASE WHEN newsletter_subscriptions.unsubscribed_at IS NOT NULL THEN CURRENT_TIMESTAMP ELSE newsletter_subscriptions.subscribed_at END,
              token = CASE WHEN newsletter_subscriptions.unsubscribed_at IS NOT NULL THEN excluded.token ELSE newsletter_subscriptions.token END,
              unsubscribed_at = NULL`,
      args: [email, crypto.randomUUID(), region],
    });
  } else {
    await db.execute({
      sql: "UPDATE newsletter_subscriptions SET unsubscribed_at = CURRENT_TIMESTAMP WHERE email = ? AND unsubscribed_at IS NULL",
      args: [email],
    });
  }
}

export async function weeklyEmailEnabled(email: string) {
  const { default: db } = await import("./db");
  const result = await db.execute({ sql: "SELECT 1 FROM newsletter_subscriptions WHERE email = ? AND unsubscribed_at IS NULL", args: [email] });
  return result.rows.length > 0;
}
