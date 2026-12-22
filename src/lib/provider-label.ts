export function providerLabel(name: string): string {
  const service = name
    .replace(/\s+(?:Amazon|Apple TV\+?|Roku)(?:\s+Prime Video)?\s+Channels?\s*$/i, "")
    .replace(/\s+(?:(?:standard|basic|premium)\s+)?(?:with ads|ad-supported)\b/i, "")
    .trim();
  if (/^peacock(?: premium(?: plus)?)?$/i.test(service)) return "Peacock";
  if (/^disney(?:\+| plus)$/i.test(service)) return "Disney+";
  const tiers = /^(?:(?:basic|standard|premium|essential|ultimate)(?:\s+|$))?(?:ad[- ]free|with showtime|\+\s*showtime|showtime)?$/i;
  const maxTier = service.match(/^(?:hbo\s+)?max(?:\s+(.+))?$/i);
  if (maxTier && (!maxTier[1] || tiers.test(maxTier[1]))) return "HBO Max";
  if (/^(?:amazon\s+)?prime video$/i.test(service)) return "Prime Video";
  const paramountTier = service.match(/^paramount(?:\+| plus)(?:\s+(.+))?$/i);
  if (paramountTier && (!paramountTier[1] || tiers.test(paramountTier[1]))) return "Paramount+";
  if (/^amc(?:\+| plus)$/i.test(service)) return "AMC+";
  if (/^crave(?: starz)?$/i.test(service)) return "Crave";
  return service;
}

export function dedupeProviderLabels<T extends { provider_name: string; provider_id?: number; provider_ids?: number[] }>(providers: T[]): T[] {
  const unique = new Map<string, T>();
  for (const provider of providers) {
    const name = providerLabel(provider.provider_name);
    const key = name.toLowerCase();
    const existing = unique.get(key);
    // Prefer a standalone icon and ID, while preserving the IDs of equivalent listings.
    const representative = !existing || provider.provider_name.toLowerCase() === key ? provider : existing;
    const ids = [existing?.provider_id, provider.provider_id, ...(existing?.provider_ids ?? []), ...(provider.provider_ids ?? [])]
      .filter((id): id is number => typeof id === "number");
    unique.set(key, { ...representative, provider_name: name, provider_ids: [...new Set(ids)] });
  }
  return [...unique.values()];
}

// Saved preferences use stable app IDs. TMDB splits direct subscriptions
// by country and plan. Never match by display name: a channel add-on can
// share that name without being included in the standalone subscription.
const directPlans: Record<number, number[]> = {
  9: [9, 119, 2100],
  531: [531, 2303, 2616],
};

export function discoveryProviderIds(id: number, region = "US"): string {
  // TMDB uses a pipe for OR. The region filter still applies to every plan.
  if (id === 9 && region === "CA") return "119|2100";
  if (id === 531 && region === "US") return directPlans[id].join("|");
  return String(id);
}

export function matchesProvider(provider: { provider_id: number; provider_ids?: number[] }, id: number) {
  return (directPlans[id] ?? [id]).some(plan =>
    provider.provider_id === plan || provider.provider_ids?.includes(plan) === true
  );
}
