import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getSessionUser, readDb, writeDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { phoneNumber, mpesaReceipt } = (await req.json()) as {
    phoneNumber?: string;
    mpesaReceipt?: string;
  };

  const receipt = mpesaReceipt?.trim().toUpperCase();
  if (!receipt || receipt.length < 6) {
    return NextResponse.json(
      { error: "Please enter a valid M-Pesa transaction code (e.g. SGR8X9Y2Z1)." },
      { status: 400 }
    );
  }

  const db = await readDb();
  if (db.payments.some((p) => p.mpesaReceipt === receipt)) {
    return NextResponse.json(
      { error: "This M-Pesa transaction code has already been submitted." },
      { status: 409 }
    );
  }

  const reference = `CB-MAN-${Date.now().toString(36).toUpperCase()}`;
  db.payments.push({
    id: crypto.randomUUID(),
    userId: user.id,
    userEmail: user.email,
    reference,
    amountKes: db.settings.monthlyPriceKes,
    phoneNumber: phoneNumber?.trim() || "N/A",
    method: "manual_mpesa",
    mpesaReceipt: receipt,
    checkoutRequestId: null,
    status: "pending",
    createdAt: new Date().toISOString(),
    verifiedAt: null,
  });
  await writeDb(db);

  return NextResponse.json({
    ok: true,
    reference,
    status: "pending",
    message:
      "Payment submitted for admin verification. Your subscription will activate once verified.",
  });
}
