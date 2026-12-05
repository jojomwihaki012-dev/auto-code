import { NextResponse } from "next/server";
import {
  AUTH_SECRET_IS_DEFAULT,
  getSessionUser,
  readDb,
  checkUserAccess,
} from "@/lib/db";

export async function GET() {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readDb();
  const users = db.users.map((u) => {
    const access = checkUserAccess(u);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      trialStartedAt: u.trialStartedAt,
      trialExpiresAt: u.trialExpiresAt,
      subscriptionStatus: u.subscriptionStatus,
      subscriptionExpiresAt: u.subscriptionExpiresAt,
      accessStatus: access.status,
      hasAccess: access.hasAccess,
      createdAt: u.createdAt,
    };
  });

  return NextResponse.json({
    users,
    payments: [...db.payments].reverse(),
    settings: db.settings,
    authSecretIsDefault: AUTH_SECRET_IS_DEFAULT,
  });
}
