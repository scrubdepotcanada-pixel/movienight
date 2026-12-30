// Free trials have ended: free users unlock features with a short ad, or buy Premium.
// Trials that already started keep running until they end (see lib/premium.ts).
export async function POST() {
  return Response.json({ error: "Free trials have ended. Watch a short ad to unlock a filter for the day, or choose a Premium plan." }, { status: 410 });
}
