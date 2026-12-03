import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getSessionUser, readDb, writeDb } from "@/lib/db";

function normalizeKenyanPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 10) return "254" + digits.slice(1);
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    return "254" + digits;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { phoneNumber } = (await req.json()) as { phoneNumber?: string };
  const normalizedPhone = normalizeKenyanPhone(phoneNumber ?? "");
  if (!normalizedPhone) {
    return NextResponse.json(
      { error: "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678)." },
      { status: 400 }
    );
  }

  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callbackUrl = process.env.MPESA_CALLBACK_URL;

  if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackUrl) {
    return NextResponse.json(
      {
        darajaConfigured: false,
        error:
          "Automatic Safaricom Daraja STK Push is not configured on the server. Use the Manual M-Pesa payment option below.",
      },
      { status: 503 }
    );
  }

  const db = await readDb();
  const amount = db.settings.monthlyPriceKes;
  const reference = `CB-${Date.now().toString(36).toUpperCase()}`;

  try {
    const baseUrl =
      process.env.MPESA_ENV === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const tokenRes = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${auth}` } }
    );
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.json(
        { error: "Failed to authenticate with Safaricom Daraja API." },
        { status: 502 }
      );
    }

    const timestamp = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, "")
      .slice(0, 14);
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString(
      "base64"
    );

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: amount,
        PartyA: normalizedPhone,
        PartyB: shortcode,
        PhoneNumber: normalizedPhone,
        CallBackURL: callbackUrl,
        AccountReference: reference,
        TransactionDesc: "CodeBona AI Monthly Subscription",
      }),
    });

    const stkData = (await stkRes.json()) as {
      CheckoutRequestID?: string;
      ResponseCode?: string;
      errorMessage?: string;
    };

    if (stkData.ResponseCode !== "0" || !stkData.CheckoutRequestID) {
      return NextResponse.json(
        { error: stkData.errorMessage || "STK Push initiation failed." },
        { status: 502 }
      );
    }

    db.payments.push({
      id: crypto.randomUUID(),
      userId: user.id,
      userEmail: user.email,
      reference,
      amountKes: amount,
      phoneNumber: normalizedPhone,
      method: "daraja_stk",
      mpesaReceipt: null,
      checkoutRequestId: stkData.CheckoutRequestID,
      status: "pending",
      createdAt: new Date().toISOString(),
      verifiedAt: null,
    });
    await writeDb(db);

    return NextResponse.json({
      ok: true,
      reference,
      checkoutRequestId: stkData.CheckoutRequestID,
      amountKes: amount,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Daraja request failed" },
      { status: 500 }
    );
  }
}
