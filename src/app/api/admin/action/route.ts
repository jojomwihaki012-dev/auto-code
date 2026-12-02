import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, readDb, writeDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as {
    action:
      | "approve_payment"
      | "grant_access"
      | "extend_30_days"
      | "suspend_user"
      | "update_price";
    paymentId?: string;
    userId?: string;
    monthlyPriceKes?: number;
  };

  const db = await readDb();

  if (body.action === "update_price") {
    const price = Number(body.monthlyPriceKes);
    if (!Number.isFinite(price) || price < 1) {
      return NextResponse.json({ error: "Invalid price" }, { status: 400 });
    }
    db.settings.monthlyPriceKes = Math.round(price);
    await writeDb(db);
    return NextResponse.json({ ok: true, settings: db.settings });
  }

  if (body.action === "approve_payment" && body.paymentId) {
    const payment = db.payments.find((p) => p.id === body.paymentId);
    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    payment.status = "completed";
    payment.verifiedAt = new Date().toISOString();

    const user = db.users.find((u) => u.id === payment.userId);
    if (user) {
      const baseTime =
        user.subscriptionExpiresAt &&
        new Date(user.subscriptionExpiresAt).getTime() > Date.now()
          ? new Date(user.subscriptionExpiresAt).getTime()
          : Date.now();
      user.subscriptionStatus = "active";
      user.subscriptionExpiresAt = new Date(
        baseTime + 30 * 24 * 60 * 60 * 1000
      ).toISOString();
    }
    await writeDb(db);
    return NextResponse.json({ ok: true });
  }

  if (body.userId) {
    const user = db.users.find((u) => u.id === body.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (body.action === "grant_access" || body.action === "extend_30_days") {
      const baseTime =
        user.subscriptionExpiresAt &&
        new Date(user.subscriptionExpiresAt).getTime() > Date.now()
          ? new Date(user.subscriptionExpiresAt).getTime()
          : Date.now();
      user.subscriptionStatus = "active";
      user.subscriptionExpiresAt = new Date(
        baseTime + 30 * 24 * 60 * 60 * 1000
      ).toISOString();
    } else if (body.action === "suspend_user") {
      user.subscriptionStatus = "suspended";
    }

    await writeDb(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
