import db from "@/lib/db";

/**
 * Rewarded unlocks, shared by the website and the iPhone app: one ad unlocks one feature for
 * the rest of the viewer's local day, across reloads, New Picks and saved sessions.
 * At most one unlock per feature per account per day.
 */
export const REWARD_FEATURES = ["runtime", "rating", "language", "person", "session"] as const;
export type RewardFeature = typeof REWARD_FEATURES[number];

/** The local calendar dates that are "today" somewhere on Earth right now (UTC−12 to UTC+14). */
function currentDates(now = Date.now()) {
  const hour = 3600_000;
  return new Set([-12, 0, 14].map((offset) => new Date(now + offset * hour).toISOString().slice(0, 10)));
}

/** A client's local date is accepted only if it is today in some time zone, so old unlocks can't be replayed. */
export function validRewardDay(day: unknown): day is string {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && currentDates().has(day);
}

export async function dailyUnlocks(familyId: string, day: string | null | undefined): Promise<Set<string>> {
  if (!validRewardDay(day)) return new Set();
  const rows = (await db.execute({
    sql: "SELECT feature FROM daily_rewards WHERE family_id = ? AND day = ?",
    args: [familyId, day],
  })).rows;
  return new Set(rows.map((row) => String(row.feature)));
}

/** Records today's unlock. Returns false when this feature was already unlocked today (the daily cap). */
export async function claimDailyUnlock(familyId: string, feature: RewardFeature, day: string): Promise<boolean> {
  const result = await db.execute({
    sql: "INSERT OR IGNORE INTO daily_rewards (family_id, feature, day) VALUES (?, ?, ?)",
    args: [familyId, feature, day],
  });
  return result.rowsAffected > 0;
}
