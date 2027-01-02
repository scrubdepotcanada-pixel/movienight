import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { initDB } from "@/lib/db";
import { getOrCreateFamily } from "@/lib/session";
import { setWeeklyEmail, weeklyEmailEnabled } from "@/lib/newsletter";
import { getWatchRegion } from "@/lib/server-watch-region";

// The weekly email switch in the iPhone and Android apps (and the website's email settings page).
async function account() {
  const user = (await auth())?.user;
  const email = user?.email?.trim().toLowerCase();
  return user?.id && email ? email : null;
}

export async function GET() {
  const email = await account();
  const headers = { "Cache-Control": "private, no-store" };
  // Guests have no email address to send to.
  if (!email) return NextResponse.json({ available: false, enabled: false }, { headers });
  await initDB();
  return NextResponse.json({ available: true, enabled: await weeklyEmailEnabled(email), email }, { headers });
}

export async function PUT(req: Request) {
  const email = await account();
  if (!email) return NextResponse.json({ error: "Sign in with an account that has an email address." }, { status: 401 });
  const data = await req.json().catch(() => null);
  if (typeof data?.enabled !== "boolean") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  await initDB();
  await getOrCreateFamily(); // the audience is signed-in families
  await setWeeklyEmail(email, data.enabled, await getWatchRegion());
  return NextResponse.json({ enabled: data.enabled });
}
