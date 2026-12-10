import db from "./db";
import { getWatchProviders, getTVWatchProviders } from "./tmdb";

export interface Provider {
  id: number;
  name: string;
}

// Union of every family profile's chosen services; empty means "any subscription service".
export async function getFamilyServiceIds(familyId: string): Promise<number[]> {
  const rows = await db.execute({
    sql: "SELECT preferred_providers FROM members WHERE family_id = ? AND preferred_providers IS NOT NULL",
    args: [familyId],
  });
  const ids = new Set<number>();
  for (const row of rows.rows) {
    try {
      const parsed: unknown = JSON.parse(String(row.preferred_providers));
      if (Array.isArray(parsed)) parsed.forEach((id) => Number.isFinite(Number(id)) && ids.add(Number(id)));
    } catch {
      // ignore a malformed profile preference
    }
  }
  return [...ids];
}

export async function getSubscriptionProviders(kind: "movie" | "show", mediaId: number, region: string): Promise<Provider[]> {
  const result = kind === "show" ? await getTVWatchProviders(mediaId, region) : await getWatchProviders(mediaId, region);
  return (result.flatrate ?? []).map((p) => ({ id: Number(p.provider_id), name: String(p.provider_name) }));
}

export function onServices(providers: Provider[], serviceIds: number[]): Provider[] {
  return serviceIds.length === 0 ? providers : providers.filter((p) => serviceIds.includes(p.id));
}

// Providers that are on the family's services now but weren't at the last check.
export function newlyAvailable(previous: Provider[], current: Provider[], serviceIds: number[]): Provider[] {
  const before = new Set(previous.map((p) => p.id));
  return onServices(current, serviceIds).filter((p) => !before.has(p.id));
}

export function parseProviders(value: unknown): Provider[] {
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((p) => ({ id: Number(p.id), name: String(p.name) })) : [];
  } catch {
    return [];
  }
}
