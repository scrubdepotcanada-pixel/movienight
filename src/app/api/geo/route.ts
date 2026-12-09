import { NextRequest, NextResponse } from "next/server";
import { resolveWatchRegion } from "@/lib/server-watch-region";
import { WATCH_REGION_COOKIE } from "@/lib/watch-region";

export async function GET(req: NextRequest) {
  const settings = await resolveWatchRegion(req.headers, req.cookies.get(WATCH_REGION_COOKIE)?.value);
  return NextResponse.json(settings, { headers: { "Cache-Control": "private, no-store" } });
}
