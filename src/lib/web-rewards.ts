import db from "@/lib/db";

/** Features a free visitor can unlock for one picker session by watching a rewarded ad on the website. */
export const WEB_REWARD_FEATURES = ["runtime", "rating", "language", "person", "session"] as const;
export type WebRewardFeature = typeof WEB_REWARD_FEATURES[number];

const SESSION_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function validRewardSession(sessionId: unknown): sessionId is string {
  return typeof sessionId === "string" && SESSION_ID.test(sessionId);
}

export async function sessionUnlocks(familyId: string, sessionId: string | null | undefined): Promise<Set<string>> {
  if (!sessionId || !validRewardSession(sessionId.replace(/^ios:\d+:/, ""))) return new Set();
  const rows = (await db.execute({
    sql: "SELECT feature FROM web_session_rewards WHERE family_id = ? AND session_id = ?",
    args: [familyId, sessionId],
  })).rows;
  return new Set(rows.map((row) => String(row.feature)));
}

export async function grantSessionUnlock(familyId: string, sessionId: string, feature: WebRewardFeature) {
  await db.execute({
    sql: "INSERT OR IGNORE INTO web_session_rewards (family_id, session_id, feature) VALUES (?, ?, ?)",
    args: [familyId, sessionId, feature],
  });
}
