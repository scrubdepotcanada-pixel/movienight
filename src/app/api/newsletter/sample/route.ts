import { NextRequest } from "next/server";
import { buildWeekly, DEFAULT_SERVICES, serviceNames, type EmailCap } from "@/lib/weekly-newsletter";
import { weeklyContent } from "@/lib/weekly-email";
import { watchRegion } from "@/lib/watch-region";

export const dynamic = "force-dynamic";

/**
 * A sample weekly email for a country, rating cap and services (public data only, no personal data):
 * /api/newsletter/sample?region=CA&cap=PG&services=8,9,337. Leaving dates are left out here so samples
 * never spend Watchmode credits.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const region = watchRegion(p.get("region") ?? "US");
  const cap = (["G", "PG", "PG-13", "R"].includes(p.get("cap") ?? "") ? p.get("cap") : "PG") as EmailCap;
  const ids = (p.get("services") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8);
  const services = await serviceNames(region, ids.length ? ids : DEFAULT_SERVICES);
  const content = await buildWeekly(region, cap, services, undefined, { leaving: false });
  const { html, subject } = weeklyContent(content, "https://www.nextmovie.app/newsletter");
  if (p.get("format") === "json") return Response.json({ subject, ...content });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "public, max-age=3600" } });
}
