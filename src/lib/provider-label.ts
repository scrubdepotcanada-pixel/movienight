export function providerLabel(name: string): string {
  const service = name
    .replace(/\s+(?:Amazon|Apple TV\+?|Roku)(?:\s+Prime Video)?\s+Channels?\s*$/i, "")
    .replace(/\s+(?:(?:standard|basic|premium)\s+)?(?:with ads|ad-supported)\b/i, "")
    .trim();
  if (/^peacock(?: premium(?: plus)?)?$/i.test(service)) return "Peacock";
  if (/^disney(?:\+| plus)$/i.test(service)) return "Disney+";
  const tiers = /^(?:basic|standard|premium|essential|ad[- ]free|ultimate|with showtime|\+ showtime|showtime)$/i;
  const maxTier = service.match(/^(?:hbo\s+)?max(?:\s+(.+))?$/i);
  if (maxTier && (!maxTier[1] || tiers.test(maxTier[1].replace(/^ultimate\s+/, "")))) return "HBO Max";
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

export function matchesProvider(provider: { provider_id: number; provider_ids?: number[] }, id: number) {
  return provider.provider_id === id || provider.provider_ids?.includes(id) === true;
}
