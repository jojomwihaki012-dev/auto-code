import { NextResponse } from "next/server";
import { getSessionUser, readDb, writeDb, checkUserAccess } from "@/lib/db";

export async function POST() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await readDb();
  const user = db.users.find((u) => u.id === sessionUser.id);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const currentAccess = checkUserAccess(user);
  if (currentAccess.hasAccess) {
    return NextResponse.json({
      ok: true,
      accessStatus: currentAccess.status,
      trialExpiresAt: user.trialExpiresAt,
    });
  }

  // Only grant 30-minute free trial if never started before
  if (!user.trialStartedAt) {
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000);
    user.trialStartedAt = now.toISOString();
    user.trialExpiresAt = expires.toISOString();
    user.subscriptionStatus = "trial";
    await writeDb(db);

    return NextResponse.json({
      ok: true,
      accessStatus: "trial",
      trialExpiresAt: user.trialExpiresAt,
    });
  }

  return NextResponse.json(
    {
      error: "Your 30-minute free trial has expired. Please subscribe to continue.",
      accessStatus: "expired",
    },
    { status: 403 }
  );
}
