import { type NextRequest, NextResponse } from "next/server";
import { getRequestWatchRegion } from "@/lib/server-watch-region";
import { cardSummary } from "@/lib/tmdb";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const ids = [...new Set(query.get("ids")?.split(",").map(Number))];
  if (!ids.length || ids.length > 10 || ids.some(id => !Number.isSafeInteger(id) || id < 1))
    return NextResponse.json({ error: "Invalid titles" }, { status: 400 });
  const region = await getRequestWatchRegion(req);
  const rows = await Promise.all(ids.map(id => cardSummary(id, query.get("kind")==="show", region).catch(() => null)));
  return NextResponse.json({region, rows:rows.filter(Boolean)}, {headers:{"Cache-Control":"private, no-store"}});
}
