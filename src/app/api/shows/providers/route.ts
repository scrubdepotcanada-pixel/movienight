import { watchRegion as selectedWatchRegion, WATCH_REGION_COOKIE } from "@/lib/watch-region";
import { NextRequest, NextResponse } from "next/server";
import { getTVWatchProviders } from "@/lib/tmdb";

export async function GET(req: NextRequest) {
  const showId = req.nextUrl.searchParams.get("showId");
  const region = selectedWatchRegion(req.cookies.get(WATCH_REGION_COOKIE)?.value);

  if (!showId) {
    return NextResponse.json({ error: "Missing showId" }, { status: 400 });
  }

  const providers = await getTVWatchProviders(Number(showId), region);
  return NextResponse.json(providers);
}
