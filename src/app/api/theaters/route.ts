import { NextRequest, NextResponse } from "next/server";

/**
 * Movie theaters near a location, closest first, up to 30 km (OpenStreetMap data via the Overpass API).
 * Used by "Where to watch" on Android and the website (the iPhone app searches Apple Maps on the device).
 * The location is rounded to ~1 km before it leaves our server, and it is never stored.
 */
const RADIUS_M = 30_000;
const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

type Theater = { name: string; distanceKm: number; lat: number; lon: number; address: string | null; website: string | null };
const cache = new Map<string, { at: number; theaters: Theater[] }>();

function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLon - aLon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

async function overpass(query: string) {
  for (const url of MIRRORS) {
    const res = await fetch(url, {
      method: "POST", body: new URLSearchParams({ data: query }),
      headers: { "User-Agent": "NextMovie/1.0 (theater finder)" }, signal: AbortSignal.timeout(12_000),
    }).catch(() => null);
    if (res?.ok) return (await res.json()) as { elements?: Array<{ lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }> };
  }
  return null;
}

export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lon = Number(req.nextUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    return NextResponse.json({ error: "lat and lon required" }, { status: 400 });
  // ~1 km grid: enough for "closest theater", and the exact spot never reaches a third party.
  const qLat = Math.round(lat * 100) / 100, qLon = Math.round(lon * 100) / 100;
  const key = `${qLat},${qLon}`;
  const hit = cache.get(key);
  const headers = { "Cache-Control": "private, max-age=3600" };
  if (hit && Date.now() - hit.at < 6 * 3600_000) return NextResponse.json({ theaters: hit.theaters, radiusKm: 30 }, { headers });

  const data = await overpass(
    `[out:json][timeout:10];(node["amenity"="cinema"](around:${RADIUS_M},${qLat},${qLon});way["amenity"="cinema"](around:${RADIUS_M},${qLat},${qLon}););out center tags 80;`);
  if (!data) return NextResponse.json({ error: "Theater search is unavailable right now." }, { status: 503 });

  const seen = new Set<string>();
  const theaters = (data.elements ?? []).flatMap((e) => {
    const t = e.tags ?? {};
    const pLat = e.lat ?? e.center?.lat, pLon = e.lon ?? e.center?.lon;
    if (!t.name || pLat == null || pLon == null) return [];
    const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    const address = [street, t["addr:city"]].filter(Boolean).join(", ") || null;
    return [{ name: t.name, lat: pLat, lon: pLon, address, website: t.website || t["contact:website"] || null,
      distanceKm: Math.round(km(lat, lon, pLat, pLon) * 10) / 10 }];
  }).filter((t) => t.distanceKm <= 30 && !seen.has(t.name.toLowerCase()) && seen.add(t.name.toLowerCase()))
    .sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 15);

  cache.set(key, { at: Date.now(), theaters });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return NextResponse.json({ theaters, radiusKm: 30 }, { headers });
}
