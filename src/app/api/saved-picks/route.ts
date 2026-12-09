import { NextResponse } from "next/server";
import { auth } from "@/auth";
import db, { initDB } from "@/lib/db";
import { getOrCreateFamily } from "@/lib/session";
import { getFamilyPremiumStatus } from "@/lib/premium";

export async function GET() {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({ error: "Sign in to view saved picks." }, { status: 401 });
  const family = await getOrCreateFamily();
  const [saved, premium] = await Promise.all([
    db.execute({
      sql: "SELECT media_id AS id, title, kind FROM saved_picks WHERE account_id = ? ORDER BY saved_at DESC",
      args: [identity],
    }),
    family ? getFamilyPremiumStatus(family) : null,
  ]);
  return NextResponse.json({ picks: saved.rows, isPremium: Boolean(premium?.isPremium) });
}

export async function POST(req: Request) {
  const identity = (await auth())?.user?.id;
  if (!identity) return NextResponse.json({ error: "Sign in to save this pick." }, { status: 401 });
  const data = await req.json().catch(() => null);
  const title = typeof data?.title === "string" ? data.title.trim() : "";
  if (!Number.isSafeInteger(data?.id) || data.id < 1 || !title || title.length > 250 ||
    (data.kind !== "movie" && data.kind !== "show")) {
    return NextResponse.json({ error: "Invalid pick." }, { status: 400 });
  }
  await initDB();
  await db.execute({
    sql: "INSERT INTO saved_picks (account_id, media_id, kind, title) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING",
    args: [identity, data.id, data.kind, title],
  });
  return NextResponse.json({ saved: true });
}
