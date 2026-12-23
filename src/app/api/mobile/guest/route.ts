import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily } from "@/lib/session";

export async function POST() {
  if ((await auth())?.user?.id) return new NextResponse(null, { status: 409 });
  const id = await getOrCreateFamily();
  if (!id?.startsWith("guest_")) return new NextResponse(null, { status: 403 });
  return NextResponse.json({
    token: id, cookieName: "guest_family_id",
    expiresAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    user: { id, name: "Guest", email: null },
  }, { headers: { "Cache-Control": "private, no-store" } });
}
