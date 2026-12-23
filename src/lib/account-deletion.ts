import db from "./db";
import { getStripe } from "./stripe";

const MEMBERS = "SELECT id FROM members WHERE family_id = ?";
const SWIPES = "SELECT id FROM swipe_sessions WHERE family_id = ?";

// Permanently deletes a signed-in account's data. Kept on purpose: payment records
// (7-year legal retention per the privacy policy), the one-trial-per-account marker
// in premium_trials (ids only), and hashed newsletter delivery logs.
export async function deleteAccount(familyId: string, accountId: string, email: string | null) {
  const family = await db.execute({
    sql: "SELECT stripe_subscription_id, subscription_plan, premium_until FROM families WHERE id = ? AND google_id = ?",
    args: [familyId, accountId],
  });
  if (family.rows.length === 0) throw new Error("Account not found");

  // Stop web billing first; if Stripe refuses, nothing is deleted so nobody is charged with no account.
  const subscriptionId = family.rows[0].stripe_subscription_id;
  if (typeof subscriptionId === "string" && subscriptionId) {
    const stripe = getStripe();
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    if (subscription.status !== "canceled") await stripe.subscriptions.cancel(subscriptionId);
  }

  const byMember = (table: string) => ({ sql: `DELETE FROM ${table} WHERE member_id IN (${MEMBERS})`, args: [familyId] });
  const byEmail = (table: string) => ({ sql: `DELETE FROM ${table} WHERE lower(email) = ?`, args: [email?.toLowerCase() ?? ""] });
  const byAccount = (table: string) => ({ sql: `DELETE FROM ${table} WHERE account_id = ?`, args: [accountId] });

  await db.batch([
    { sql: `DELETE FROM swipe_votes WHERE session_id IN (${SWIPES})`, args: [familyId] },
    { sql: `DELETE FROM swipe_candidates WHERE session_id IN (${SWIPES})`, args: [familyId] },
    { sql: "DELETE FROM swipe_sessions WHERE family_id = ?", args: [familyId] },
    byMember("swipe_votes"),
    byMember("watched_movies"),
    byMember("recommendations"),
    byMember("liked_movies"),
    byMember("disliked_movies"),
    byMember("archived_picker_sessions"),
    byMember("watchlist"),
    { sql: "DELETE FROM members WHERE family_id = ?", args: [familyId] },
    { sql: "DELETE FROM filter_events WHERE family_id = ?", args: [familyId] },
    byAccount("saved_picks"),
    byAccount("streaming_alert_settings"),
    byAccount("saved_pick_availability"),
    ...(email ? [byEmail("newsletter_subscriptions"), byEmail("feature_notifications"), byEmail("feedback")] : []),
    { sql: "DELETE FROM mobile_filter_rewards WHERE family_id = ?", args: [familyId] },
    { sql: "DELETE FROM daily_rewards WHERE family_id = ?", args: [familyId] },
    { sql: "DELETE FROM apple_accounts WHERE family_id = ?", args: [familyId] },
    { sql: "DELETE FROM families WHERE id = ?", args: [familyId] },
  ], "write");
}
