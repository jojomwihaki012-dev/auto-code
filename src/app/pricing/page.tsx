"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  Smartphone,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { CustomerCare } from "@/components/CustomerCare";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

interface MeResponse {
  authenticated: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    accessStatus: string;
    hasAccess: boolean;
    trialExpiresAt: string | null;
    subscriptionExpiresAt: string | null;
  } | null;
  settings: {
    monthlyPriceKes: number;
    paybillOrTill: string;
    accountName: string;
  };
}

export default function PricingPage() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [phone, setPhone] = useState("");
  const [receipt, setReceipt] = useState("");
  const [paymentState, setPaymentState] = useState<
    "idle" | "pending" | "success" | "manual_submitted"
  >("idle");
  const [showManual, setShowManual] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(setMe)
      .catch(() => {});
  }, []);

  // Poll payment status when STK push is pending
  useEffect(() => {
    if (paymentState !== "pending" || !reference) return;
    const timer = setInterval(async () => {
      const res = await fetch(
        `/api/payments/status?reference=${encodeURIComponent(reference)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.status === "completed") {
        setPaymentState("success");
        setMessage("Payment verified! Your 30-day subscription is now active.");
      } else if (data.status === "failed") {
        setPaymentState("idle");
        setError("M-Pesa payment was cancelled or failed. Please try again.");
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [paymentState, reference]);

  const handleStkPush = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/mpesa/stk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.darajaConfigured === false) {
          setShowManual(true);
        }
        setError(data.error || "Unable to initiate STK Push.");
        return;
      }
      setReference(data.reference);
      setPaymentState("pending");
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/mpesa/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber: phone, mpesaReceipt: receipt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Submission failed.");
        return;
      }
      setReference(data.reference);
      setPaymentState("manual_submitted");
      setMessage(data.message);
    } finally {
      setSubmitting(false);
    }
  };

  const price = me?.settings?.monthlyPriceKes ?? 1500;

  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col">
      <SiteNav />
      <main className="flex-1 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8 text-center sm:text-left">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Simple pricing, <span className="gradient-text">paid with M-Pesa</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Start free for 30 minutes. When you&apos;re ready for more, one
            monthly payment unlocks 30 days of full access.
          </p>
        </div>
        <div className="flex items-center justify-between mb-8">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Workspace
          </Link>
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-cyan-400" />
            <span className="font-bold text-white">CodeBona AI</span>
          </div>
        </div>

        {/* Status Banner */}
        {me?.user && (
          <div className="mb-8 rounded-2xl border border-zinc-800 bg-[#0f1017] p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-zinc-400">Signed in as {me.user.email}</p>
              <p className="text-sm font-semibold text-white mt-0.5">
                Status:{" "}
                <span className="uppercase text-cyan-400">
                  {me.user.accessStatus}
                </span>
              </p>
            </div>
            {me.user.subscriptionExpiresAt && (
              <p className="text-xs font-mono text-zinc-400">
                Expires:{" "}
                {new Date(me.user.subscriptionExpiresAt).toLocaleDateString()}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 30-Minute Free Trial Card */}
          <div className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-purple-500/15 text-purple-300 border border-purple-500/30">
                <Clock className="h-3.5 w-3.5" /> 30-Minute Free Trial
              </span>
              <h2 className="text-2xl font-bold text-white mt-4">KES 0</h2>
              <p className="text-xs text-zinc-400 mt-2">
                Every new account receives one 30-minute free trial starting
                when you first click Start Coding.
              </p>
              <ul className="mt-5 space-y-2.5 text-xs text-zinc-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-purple-400" /> Full
                  autonomous coding workspace
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-purple-400" /> Separate
                  full-screen coding mode
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-purple-400" /> VS Code
                  Bridge &amp; Local Folder Sync
                </li>
              </ul>
            </div>
            <Link
              href={me?.authenticated ? "/workspace" : "/login"}
              className="mt-6 w-full py-2.5 rounded-xl text-center text-sm font-medium border border-zinc-700 hover:bg-zinc-800 text-zinc-200 transition"
            >
              {me?.authenticated ? "Go to Workspace" : "Create Free Account"}
            </Link>
          </div>

          {/* Monthly Subscription Card + M-Pesa */}
          <div className="rounded-2xl border border-cyan-500/40 bg-[#0f1017] p-6 shadow-[0_0_30px_rgba(6,182,212,0.1)]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              <ShieldCheck className="h-3.5 w-3.5" /> Monthly Pro Plan
            </span>
            <div className="mt-4 flex items-baseline gap-2">
              <h2 className="text-3xl font-bold text-white">
                KES {price.toLocaleString()}
              </h2>
              <span className="text-xs text-zinc-400">/ 30 days</span>
            </div>

            {paymentState === "pending" ? (
              <div className="mt-6 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-center space-y-2">
                <Loader2 className="h-6 w-6 text-cyan-400 animate-spin mx-auto" />
                <p className="text-sm font-medium text-white">
                  M-Pesa STK Push Sent
                </p>
                <p className="text-xs text-zinc-300">
                  Check your phone and enter your M-Pesa PIN. Reference:{" "}
                  <span className="font-mono">{reference}</span>
                </p>
              </div>
            ) : paymentState === "success" ? (
              <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center space-y-2">
                <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto" />
                <p className="text-sm font-medium text-white">
                  Payment Successful!
                </p>
                <p className="text-xs text-emerald-200">{message}</p>
                <Link
                  href="/workspace"
                  className="inline-block mt-2 px-4 py-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white"
                >
                  Open Coding Workspace
                </Link>
              </div>
            ) : paymentState === "manual_submitted" ? (
              <div className="mt-6 rounded-xl border border-purple-500/30 bg-purple-500/10 p-4 space-y-2">
                <p className="text-sm font-medium text-white">
                  Receipt Submitted ({reference})
                </p>
                <p className="text-xs text-zinc-300">{message}</p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {error && (
                  <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {error}
                  </div>
                )}

                <form onSubmit={handleStkPush} className="space-y-3">
                  <label htmlFor="mpesa-phone" className="block text-xs text-zinc-400">
                    Kenyan M-Pesa Phone Number
                  </label>
                  <div className="relative">
                    <Smartphone className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" aria-hidden />
                    <input
                      id="mpesa-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0712345678 or 254712345678"
                      className="w-full rounded-xl border border-zinc-800 bg-[#07070b] pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? "Sending STK Push…" : `Pay KES ${price.toLocaleString()} with M-Pesa`}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowManual((v) => !v)}
                  className="text-xs text-zinc-400 hover:text-zinc-200 underline cursor-pointer"
                >
                  {showManual
                    ? "Hide manual M-Pesa option"
                    : "Pay manually via M-Pesa Paybill/Till"}
                </button>

                {showManual && (
                  <form
                    onSubmit={handleManualSubmit}
                    className="space-y-3 pt-3 border-t border-zinc-800"
                  >
                    <p className="text-xs text-zinc-400">
                      Send <strong>KES {price.toLocaleString()}</strong> to{" "}
                      <strong>{me?.settings?.paybillOrTill || "174379"}</strong>{" "}
                      ({me?.settings?.accountName || "CodeBona AI"}), then enter
                      your M-Pesa transaction code below:
                    </p>
                    <label htmlFor="mpesa-receipt" className="block text-xs text-zinc-400">
                      M-Pesa transaction code
                    </label>
                    <input
                      id="mpesa-receipt"
                      type="text"
                      required
                      value={receipt}
                      onChange={(e) => setReceipt(e.target.value)}
                      placeholder="M-Pesa Code (e.g. SGR8X9Y2Z1)"
                      className="w-full rounded-xl border border-zinc-800 bg-[#07070b] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-purple-500"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting ? "Submitting…" : "Submit M-Pesa Code for Verification"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-8">
          <CustomerCare />
        </div>
        <p className="mt-6 text-center text-xs text-zinc-500">
          Subscriptions activate only after verified payment. Questions about
          billing? See the <Link href="/security#refunds" className="text-cyan-300 hover:underline">Subscription &amp; Refund Policy</Link>.
        </p>
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
