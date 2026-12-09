import { NextRequest, NextResponse } from "next/server";
import { watchRegion, WATCH_REGION_COOKIE } from "@/lib/watch-region";

export function GET(req: NextRequest) {
  return NextResponse.json({ country: watchRegion(req.cookies.get(WATCH_REGION_COOKIE)?.value) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
