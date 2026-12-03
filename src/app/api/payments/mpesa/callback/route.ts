import { NextRequest, NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      Body?: {
        stkCallback?: {
          CheckoutRequestID?: string;
          ResultCode?: number;
          CallbackMetadata?: {
            Item?: Array<{ Name: string; Value?: string | number }>;
          };
        };
      };
    };

    const cb = body.Body?.stkCallback;
    if (!cb?.CheckoutRequestID) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const db = await readDb();
    const payment = db.payments.find(
      (p) => p.checkoutRequestId === cb.CheckoutRequestID
    );
    if (!payment) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    if (cb.ResultCode === 0) {
      const receiptItem = cb.CallbackMetadata?.Item?.find(
        (i) => i.Name === "MpesaReceiptNumber"
      );
      payment.status = "completed";
      payment.mpesaReceipt = receiptItem?.Value
        ? String(receiptItem.Value)
        : payment.reference;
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
    } else {
      payment.status = "failed";
    }

    await writeDb(db);
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch {
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
}
