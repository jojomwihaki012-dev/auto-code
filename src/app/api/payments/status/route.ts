import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, readDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ref = req.nextUrl.searchParams.get("reference");
  if (!ref) {
    return NextResponse.json({ error: "Reference required" }, { status: 400 });
  }

  const db = await readDb();
  const payment = db.payments.find(
    (p) => p.reference === ref && (p.userId === user.id || user.role === "admin")
  );
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }

  return NextResponse.json({
    reference: payment.reference,
    status: payment.status,
    amountKes: payment.amountKes,
    mpesaReceipt: payment.mpesaReceipt,
    verifiedAt: payment.verifiedAt,
  });
}
