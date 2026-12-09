export function providerLabel(name: string): string {
  const service = name.replace(/\s+(?:(?:standard|basic|premium)\s+)?with ads\b/i, "").trim();
  if (/^peacock(?: premium(?: plus)?)?$/i.test(service)) return "Peacock";
  if (/^disney(?:\+| plus)$/i.test(service)) return "Disney+";
  return service;
}
