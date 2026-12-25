/** "Coming soon" for titles with no streaming, rental or purchase listing yet (website). */
export interface UpcomingDetails { release_date?: string | null; next_air_date?: string | null; networks?: string[] | null }
export interface UpcomingNote { kind: "coming-soon" | "not-listed-yet"; date: string; network: string | null }

export function upcomingNote(details: UpcomingDetails, now = new Date()): UpcomingNote | null {
  const today = now.toISOString().slice(0, 10);
  const network = (details.networks ?? []).slice(0, 2).join(", ") || null;
  const next = details.next_air_date || details.release_date;
  if (next && next >= today) return { kind: "coming-soon", date: next, network };
  const released = details.release_date;
  if (released && (now.getTime() - new Date(`${released}T00:00:00Z`).getTime()) <= 30 * 86_400_000) {
    return { kind: "not-listed-yet", date: released, network };
  }
  return null;
}

export function longDate(date: string, locale = "en-US") {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(locale, { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
