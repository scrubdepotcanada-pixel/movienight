import { createClient, type Client } from "@libsql/client";

let _db: Client | null = null;

export function getDB(): Client {
  if (!_db) {
    _db = createClient({
      url: process.env.TURSO_DATABASE_URL!,
      authToken: process.env.TURSO_AUTH_TOKEN!,
    });
  }
  return _db;
}

// Some existing catalog routes resolve membership without first calling initDB.
let appleSchema: Promise<unknown> | undefined;
export function ensureAppleSchema() {
  return appleSchema ??= getDB().batch([
    `CREATE TABLE IF NOT EXISTS apple_accounts (
      family_id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS apple_purchases (
      environment TEXT NOT NULL, transaction_id TEXT NOT NULL, token TEXT NOT NULL,
      plan TEXT NOT NULL, expires INTEGER, revoked INTEGER NOT NULL, signed_at INTEGER NOT NULL,
      PRIMARY KEY (environment, transaction_id)
    )`,
    "CREATE INDEX IF NOT EXISTS apple_by_token ON apple_purchases(token)",
  ], "write").catch(error => {
    appleSchema = undefined;
    throw error;
  });
}

// The schema setup below is ~50 sequential statements (~2 s against Turso). Run it once per server
// instance instead of on every request; a failure clears the cache so the next request retries.
let schemaReady: Promise<void> | undefined;

export function initDB(): Promise<void> {
  schemaReady ??= setUpSchema().catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function setUpSchema() {
  await ensureAppleSchema();
  const db = getDB();
  await db.batch([
    `CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      google_id TEXT UNIQUE,
      email TEXT,
      name TEXT,
      avatar TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS mobile_filter_rewards (
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      feature TEXT NOT NULL,
      day TEXT NOT NULL,
      member_id INTEGER NOT NULL,
      session_id TEXT NOT NULL,
      PRIMARY KEY (family_id, feature)
    )`,
    `CREATE TABLE IF NOT EXISTS daily_rewards (
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      feature TEXT NOT NULL,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (family_id, feature, day)
    )`,
    `CREATE TABLE IF NOT EXISTS premium_trials (
      account_id TEXT PRIMARY KEY,
      family_id TEXT UNIQUE NOT NULL,
      started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id TEXT NOT NULL,
      name TEXT NOT NULL,
      avatar TEXT DEFAULT '🎬',
      age INTEGER,
      max_rating TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (family_id) REFERENCES families(id)
    )`,
    `CREATE TABLE IF NOT EXISTS watched_movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      vote_average REAL,
      certification TEXT,
      watched_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id),
      UNIQUE(member_id, tmdb_id)
    )`,
    `CREATE TABLE IF NOT EXISTS recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      vote_average REAL,
      certification TEXT,
      overview TEXT,
      release_date TEXT,
      base_movie_id INTEGER,
      category TEXT DEFAULT 'general',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id)
    )`,
    `CREATE TABLE IF NOT EXISTS liked_movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id)
    )`,
    `CREATE TABLE IF NOT EXISTS disliked_movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id),
      UNIQUE(member_id, tmdb_id)
    )`,
    `CREATE TABLE IF NOT EXISTS archived_picker_sessions (
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      content_type TEXT NOT NULL,
      archived_at TEXT NOT NULL,
      PRIMARY KEY (member_id, category, content_type)
    )`,
    `CREATE TABLE IF NOT EXISTS swipe_sessions (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      content_type TEXT DEFAULT 'movie',
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (family_id) REFERENCES families(id)
    )`,
    `CREATE TABLE IF NOT EXISTS swipe_candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      vote_average REAL,
      certification TEXT,
      overview TEXT,
      release_date TEXT,
      FOREIGN KEY (session_id) REFERENCES swipe_sessions(id)
    )`,
    `CREATE TABLE IF NOT EXISTS swipe_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      member_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      vote TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES swipe_sessions(id),
      FOREIGN KEY (member_id) REFERENCES members(id),
      UNIQUE(session_id, member_id, tmdb_id)
    )`,
    `CREATE TABLE IF NOT EXISTS watchlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      poster_path TEXT,
      vote_average REAL,
      certification TEXT,
      overview TEXT,
      release_date TEXT,
      content_type TEXT DEFAULT 'movie',
      added_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (member_id) REFERENCES members(id),
      UNIQUE(member_id, tmdb_id)
    )`,
    `CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id TEXT NOT NULL,
      plan TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'usd',
      status TEXT DEFAULT 'active',
      stripe_payment_id TEXT,
      paid_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (family_id) REFERENCES families(id)
    )`,
    `CREATE TABLE IF NOT EXISTS stripe_fulfillments (
      object_id TEXT PRIMARY KEY
    )`,
    `CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      rating INTEGER,
      what_love TEXT,
      what_missing TEXT,
      other TEXT,
      submitted_at TEXT DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS saved_picks (
      account_id TEXT NOT NULL,
      media_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      saved_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (account_id, kind, media_id)
    )`,
    `CREATE TABLE IF NOT EXISTS streaming_alert_settings (
      account_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      region TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    )`,
    // Last-seen subscription providers per saved pick; alerts fire on providers that newly appear.
    `CREATE TABLE IF NOT EXISTS saved_pick_availability (
      account_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      media_id INTEGER NOT NULL,
      region TEXT NOT NULL,
      providers TEXT NOT NULL,
      checked_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (account_id, kind, media_id)
    )`,
    `CREATE TABLE IF NOT EXISTS newsletter_subscriptions (
      email TEXT PRIMARY KEY,
      token TEXT UNIQUE NOT NULL,
      subscribed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      unsubscribed_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS newsletter_deliveries (
      edition TEXT NOT NULL,
      recipient_hash TEXT NOT NULL,
      accepted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (edition, recipient_hash)
    )`,
    `CREATE TABLE IF NOT EXISTS feature_notifications (
      email TEXT NOT NULL,
      feature TEXT NOT NULL,
      requested_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (email, feature)
    )`,
    `CREATE TABLE IF NOT EXISTS filter_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id TEXT,
      filter_name TEXT NOT NULL,
      filter_value TEXT,
      is_guest INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`,
  ]);

  // Migrations: add new columns to existing tables if missing
  const migrations = [
    "ALTER TABLE recommendations ADD COLUMN category TEXT DEFAULT 'general'",
    "ALTER TABLE liked_movies ADD COLUMN category TEXT DEFAULT 'general'",
    "ALTER TABLE disliked_movies ADD COLUMN category TEXT DEFAULT 'general'",
    "ALTER TABLE members ADD COLUMN age INTEGER",
    "ALTER TABLE members ADD COLUMN max_rating TEXT",
    "ALTER TABLE families ADD COLUMN google_id TEXT",
    "ALTER TABLE families ADD COLUMN email TEXT",
    "ALTER TABLE families ADD COLUMN name TEXT",
    "ALTER TABLE families ADD COLUMN avatar TEXT",
    "ALTER TABLE recommendations ADD COLUMN release_date TEXT",
    "ALTER TABLE recommendations ADD COLUMN content_type TEXT DEFAULT 'movie'",
    "ALTER TABLE watched_movies ADD COLUMN content_type TEXT DEFAULT 'movie'",
    "ALTER TABLE families ADD COLUMN premium_until TEXT",
    "ALTER TABLE families ADD COLUMN subscription_plan TEXT",
    "ALTER TABLE families ADD COLUMN ip_address TEXT",
    "ALTER TABLE families ADD COLUMN stripe_customer_id TEXT",
    "ALTER TABLE families ADD COLUMN stripe_subscription_id TEXT",
    "ALTER TABLE families ADD COLUMN gifted_at TEXT",
    "ALTER TABLE families ADD COLUMN feedback_email_sent_at TEXT",
    "ALTER TABLE families ADD COLUMN expiry_email_sent_at TEXT",
    "ALTER TABLE liked_movies ADD COLUMN rating INTEGER",
    "ALTER TABLE liked_movies ADD COLUMN content_type TEXT DEFAULT 'movie'",
    "ALTER TABLE disliked_movies ADD COLUMN content_type TEXT DEFAULT 'movie'",
    "ALTER TABLE disliked_movies ADD COLUMN feedback_type TEXT DEFAULT 'disliked'",
    "ALTER TABLE watched_movies ADD COLUMN feedback_type TEXT DEFAULT 'watched'",
    "ALTER TABLE recommendations ADD COLUMN reason TEXT",
    "ALTER TABLE members ADD COLUMN preferred_providers TEXT",
    // Dedup tracker for the general "we'd love your feedback" broadcast —
    // separate from feedback_email_sent_at, which belongs to the gifted-
    // premium day-7/day-30 drip and has its own dedup meaning.
    "ALTER TABLE families ADD COLUMN general_feedback_email_sent_at TEXT",
    // JSON array of the member ids voting in a swipe session; NULL on older rows means the whole family.
    "ALTER TABLE swipe_sessions ADD COLUMN member_ids TEXT",
    // 1 = sign-up looked automated (see lib/bot-signups.ts): no alert, not counted, no free trial.
    "ALTER TABLE families ADD COLUMN suspected_bot INTEGER DEFAULT 0",
    // Streaming country for the weekly email, saved when someone subscribes or opens email settings.
    "ALTER TABLE newsletter_subscriptions ADD COLUMN region TEXT",
    // "Your pick this week" history, so the same movie is never suggested twice.
    "CREATE TABLE IF NOT EXISTS newsletter_picks (recipient_hash TEXT NOT NULL, tmdb_id INTEGER NOT NULL, edition TEXT NOT NULL, PRIMARY KEY (recipient_hash, tmdb_id))",
  ];
  for (const sql of migrations) {
    try {
      await db.execute(sql);
    } catch {
      // Column already exists — ignore
    }
  }
  // Mark automated sign-ups made before the check existed (cheap: only unmarked Gmail accounts with digits).
  try {
    const { isLikelyBotEmail } = await import("./bot-signups");
    const rows = await db.execute("SELECT id, email FROM families WHERE COALESCE(suspected_bot, 0) = 0 AND (lower(email) GLOB '*.[0-9][0-9][0-9][0-9][0-9]@gmail.com' OR lower(email) GLOB '*@cloudtestlabaccounts.com')");
    const ids = rows.rows.filter((r) => isLikelyBotEmail(String(r.email ?? ""))).map((r) => String(r.id));
    if (ids.length) await db.execute({ sql: `UPDATE families SET suspected_bot = 1 WHERE id IN (${ids.map(() => "?").join(",")})`, args: ids });
  } catch {
    // Never block start-up on this.
  }
}

const db = new Proxy({} as Client, {
  get(_target, prop) {
    const realDb = getDB();
    const value = (realDb as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof value === "function") {
      return value.bind(realDb);
    }
    return value;
  },
});

export default db;
