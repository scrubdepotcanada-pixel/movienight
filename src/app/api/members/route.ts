import { NextRequest, NextResponse } from "next/server";
import { getOrCreateFamily } from "@/lib/session";
import db from "@/lib/db";
import { getFamilyPremiumStatus, getMemberCount, FREE_MEMBER_LIMIT } from "@/lib/premium";

const VALID_RATINGS = ["G", "PG", "PG-13", "R", "NC-17", "ALL"];

function sanitizeMaxRating(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return VALID_RATINGS.includes(value) ? value : null;
}

function sanitizePreferredProviders(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const ids = value.filter((v) => typeof v === "number" && Number.isFinite(v)).slice(0, 15);
  return JSON.stringify(ids);
}

// Get all family members
export async function GET() {
  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json([]);

  const rows = await db.execute({
    sql: "SELECT * FROM members WHERE family_id = ? ORDER BY created_at ASC",
    args: [familyId],
  });

  return NextResponse.json(rows.rows);
}

// Create a new family member
export async function POST(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { name: requestedName, avatar, age, maxRating } = await req.json();
  let name = requestedName;

  if (!name || !name.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const premium = await getFamilyPremiumStatus(familyId);
  if (!premium.isPremium) {
    const count = await getMemberCount(familyId);
    if (count >= FREE_MEMBER_LIMIT) {
      return NextResponse.json({ error: "PREMIUM_REQUIRED", message: "Upgrade to add more family members", limit: FREE_MEMBER_LIMIT }, { status: 403 });
    }
  }

  // For guests, reuse the name from a previous session with the same IP
  if (familyId.startsWith("guest_")) {
    const ipRow = await db.execute({
      sql: "SELECT ip_address FROM families WHERE id = ?",
      args: [familyId],
    });
    const ip = ipRow.rows[0]?.ip_address;
    if (ip) {
      const prev = await db.execute({
        sql: `SELECT m.name FROM members m
              JOIN families f ON m.family_id = f.id
              WHERE f.ip_address = ? AND f.id != ? AND f.google_id IS NULL
              LIMIT 1`,
        args: [String(ip), familyId],
      });
      if (prev.rows.length > 0 && prev.rows[0].name) {
        name = String(prev.rows[0].name);
      }
    }
  }

  const ageValue = typeof age === "number" && age > 0 && age < 130 ? age : null;
  const maxRatingValue = sanitizeMaxRating(maxRating);

  const result = await db.execute({
    sql: "INSERT INTO members (family_id, name, avatar, age, max_rating) VALUES (?, ?, ?, ?, ?)",
    args: [familyId, name.trim(), avatar || "🎬", ageValue, maxRatingValue],
  });

  const member = await db.execute({
    sql: "SELECT * FROM members WHERE id = ?",
    args: [String(result.lastInsertRowid)],
  });

  return NextResponse.json(member.rows[0]);
}

// Update a family member (age, name, avatar, maxRating)
export async function PATCH(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { memberId, name, avatar, age, maxRating, preferredProviders } = await req.json();

  const existing = await db.execute({
    sql: "SELECT id FROM members WHERE id = ? AND family_id = ?",
    args: [memberId, familyId],
  });

  if (existing.rows.length === 0) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const updates: string[] = [];
  const args: (string | number | null)[] = [];
  if (typeof name === "string" && name.trim()) {
    updates.push("name = ?");
    args.push(name.trim());
  }
  if (typeof avatar === "string") {
    updates.push("avatar = ?");
    args.push(avatar);
  }
  if (age !== undefined) {
    updates.push("age = ?");
    args.push(typeof age === "number" && age > 0 && age < 130 ? age : null);
  }
  if (maxRating !== undefined) {
    updates.push("max_rating = ?");
    args.push(sanitizeMaxRating(maxRating));
  }
  if (preferredProviders !== undefined) {
    updates.push("preferred_providers = ?");
    args.push(sanitizePreferredProviders(preferredProviders));
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  args.push(memberId);
  await db.execute({
    sql: `UPDATE members SET ${updates.join(", ")} WHERE id = ?`,
    args,
  });

  const updated = await db.execute({
    sql: "SELECT * FROM members WHERE id = ?",
    args: [memberId],
  });

  return NextResponse.json(updated.rows[0]);
}

// Delete a family member
export async function DELETE(req: NextRequest) {
  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const { memberId } = await req.json();

  const member = await db.execute({
    sql: "SELECT id FROM members WHERE id = ? AND family_id = ?",
    args: [memberId, familyId],
  });

  if (member.rows.length === 0) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  await db.batch([
    { sql: "DELETE FROM swipe_votes WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM watchlist WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM archived_picker_sessions WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM recommendations WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM watched_movies WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM disliked_movies WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM liked_movies WHERE member_id = ?", args: [memberId] },
    { sql: "DELETE FROM members WHERE id = ? AND family_id = ?", args: [memberId, familyId] },
  ], "write");

  return NextResponse.json({ success: true });
}
