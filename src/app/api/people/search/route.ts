import { NextRequest, NextResponse } from "next/server";

const TMDB_BASE = "https://api.themoviedb.org/3";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q");
  if (!query || query.trim().length < 2) {
    return NextResponse.json([]);
  }

  const res = await fetch(
    `${TMDB_BASE}/search/person?query=${encodeURIComponent(query)}&include_adult=false&page=1`,
    {
      headers: {
        Authorization: `Bearer ${process.env.TMDB_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );
  const data = await res.json();
  const people: Record<string, unknown>[] = Array.isArray(data.results) ? data.results : [];
  const score = (person: Record<string, unknown>) => {
    const credits: { vote_count?: number }[] = Array.isArray(person.known_for) ? person.known_for : [];
    return Math.log1p(Number(person.popularity) || 0) * 2
      + Math.log1p(credits.reduce((total, credit) => total + (credit.vote_count || 0), 0));
  };
  const seenIdentities = new Set<string>();
  const seenLabels = new Set<string>();
  const results = people.filter((person) => person.name &&
    (person.known_for_department === "Acting" || person.known_for_department === "Directing"))
    .sort((a, b) => score(b) - score(a)).filter((person) => {
      const name = String(person.name).normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
      const id = Number(person.id);
      if (!Number.isSafeInteger(id) || id < 1) return false;
      const identity = `${id}:${person.known_for_department}`;
      const label = `${name}:${person.known_for_department}`;
      // Some TMDB records have separate IDs but render as duplicate alternatives.
      if (seenIdentities.has(identity) || seenLabels.has(label)) return false;
      seenIdentities.add(identity);
      seenLabels.add(label);
      return true;
    }).slice(0, 6).map((p: Record<string, unknown>) => ({
    id: Number(p.id),
    name: String(p.name || ""),
    known_for_department: String(p.known_for_department || ""),
    profile_path: p.profile_path ? String(p.profile_path) : null,
  }));
  return NextResponse.json(results);
}
