import { NextRequest } from "next/server";
import { buildWeekly, DEFAULT_SERVICES, personalPick, serviceNames, type EmailCap } from "@/lib/weekly-newsletter";
import { weeklyContent } from "@/lib/weekly-email";
import { watchRegion } from "@/lib/watch-region";

export const dynamic = "force-dynamic";

/**
 * A sample weekly email for a country, rating cap and services (public data only, no personal data):
 * /api/newsletter/sample?region=CA&cap=PG&services=8,9,337&likes=Home%20Alone|Elf. Leaving dates are left out here so samples
 * never spend Watchmode credits.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const region = watchRegion(p.get("region") ?? "US");
  const cap = (["G", "PG", "PG-13", "R"].includes(p.get("cap") ?? "") ? p.get("cap") : "PG") as EmailCap;
  const ids = (p.get("services") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8);
  const services = await serviceNames(region, ids.length ? ids : DEFAULT_SERVICES);
  const likes = (p.get("likes") ?? "").split("|").map((t) => t.trim()).filter(Boolean).slice(0, 3);
  const [content, pick] = await Promise.all([
    buildWeekly(region, cap, services, undefined, { leaving: false }),
    likes.length ? personalPick(region, cap, services.map((s) => s.id), likes.map((title) => ({ title })), new Set()) : Promise.resolve(null),
  ]);
  const { html, subject } = weeklyContent(content, "https://www.nextmovie.app/newsletter", pick);
  if (p.get("format") === "json") return Response.json({ subject, pick, ...content });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "public, max-age=3600" } });
}
