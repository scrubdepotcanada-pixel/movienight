import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getOrCreateFamily } from "@/lib/session";
import { deleteAccount } from "@/lib/account-deletion";

// Permanent account deletion, available from inside the app as App Store rules require.
export async function DELETE(req: NextRequest) {
  const session = await auth();
  const accountId = session?.user?.id;
  if (!accountId) return NextResponse.json({ error: "Sign in to delete your account." }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (body?.confirm !== "DELETE") {
    return NextResponse.json({ error: "Confirm by sending { confirm: \"DELETE\" }." }, { status: 400 });
  }

  const familyId = await getOrCreateFamily();
  if (!familyId) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  try {
    await deleteAccount(familyId, accountId, session.user?.email ?? null);
  } catch (err) {
    console.error("Account deletion failed", accountId, err);
    return NextResponse.json({ error: "Couldn't delete your account. Nothing was removed — please try again or email support@nextmovie.app." }, { status: 500 });
  }
  return NextResponse.json({ deleted: true });
}
