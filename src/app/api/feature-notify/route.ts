import { NextResponse } from "next/server";
import db, { initDB } from "@/lib/db";

const features = new Set(["family-swipe", "watchlist-alerts"]);

export async function POST(req: Request) {
  const data = await req.json().catch(() => null);
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !features.has(data?.feature) || data?.consent !== true) {
    return NextResponse.json({ error: "Enter a valid email and confirm you want a launch update." }, { status: 400 });
  }
  await initDB();
  await db.execute({
    sql: "INSERT INTO feature_notifications (email, feature) VALUES (?, ?) ON CONFLICT DO NOTHING",
    args: [email, data.feature],
  });
  return NextResponse.json({ saved: true });
}
