import { NextResponse } from "next/server";
import { getSessionUser, checkUserAccess, readDb } from "@/lib/db";

export async function GET() {
  const db = await readDb();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      settings: db.settings,
    });
  }

  const access = checkUserAccess(user);
  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      trialStartedAt: user.trialStartedAt,
      trialExpiresAt: user.trialExpiresAt,
      subscriptionStatus: user.subscriptionStatus,
      subscriptionExpiresAt: user.subscriptionExpiresAt,
      hasAccess: access.hasAccess,
      accessStatus: access.status,
    },
    settings: db.settings,
  });
}
