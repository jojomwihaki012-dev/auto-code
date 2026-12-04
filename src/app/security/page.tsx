import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Lock, Server, FileCheck2 } from "lucide-react";
import { CustomerCare } from "@/components/CustomerCare";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = {
  title: "Security & Privacy",
  description:
    "How CodeBona AI protects your account, projects, and M-Pesa payments — hashed passwords, signed sessions, isolated workspaces, and verified payments.",
};

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col">
      <SiteNav />
      <main className="flex-1 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Workspace
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/guide" className="text-zinc-400 hover:text-cyan-300">
              How to Use
            </Link>
            <Link href="/pricing" className="text-zinc-400 hover:text-cyan-300">
              Pricing
            </Link>
          </div>
        </div>

        <section className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <h1 className="text-2xl font-bold text-white">
              Security &amp; Privacy
            </h1>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            CodeBona AI uses industry-standard security measures to protect your
            account, saved projects, and M-Pesa payment records. While no
            website or online service can guarantee 100% immunity from every
            possible threat, we continuously maintain, monitor, and improve our
            security protections.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl border border-zinc-800 bg-[#07070b] p-4 space-y-1.5">
              <Lock className="h-4 w-4 text-purple-400" />
              <h3 className="text-xs font-semibold text-white">
                Account Protection
              </h3>
              <p className="text-xs text-zinc-400">
                Passwords are hashed with per-user salts using scrypt. Sessions
                use signed httpOnly cookies and rate-limited endpoints.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#07070b] p-4 space-y-1.5">
              <Server className="h-4 w-4 text-cyan-400" />
              <h3 className="text-xs font-semibold text-white">
                Isolated Sandboxes
              </h3>
              <p className="text-xs text-zinc-400">
                Each user&apos;s project files are stored and executed in an
                isolated per-user workspace with server-side authorization.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#07070b] p-4 space-y-1.5">
              <FileCheck2 className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold text-white">
                Verified Payments
              </h3>
              <p className="text-xs text-zinc-400">
                M-Pesa credentials stay on the server. Subscriptions activate
                only after verified Daraja callbacks or admin approval.
              </p>
            </div>
          </div>
        </section>

        {/* Policies */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div id="privacy" className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-2">
            <h2 className="text-sm font-semibold text-white">Privacy Policy</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              We collect only your name, email, and project files to operate
              your coding workspace. Your projects are private to your account.
            </p>
          </div>
          <div id="terms" className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-2">
            <h2 className="text-sm font-semibold text-white">Terms of Service</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              By using CodeBona AI, you agree to use the autonomous coding
              workspace responsibly and not attempt to bypass access controls.
            </p>
          </div>
          <div id="refunds" className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-2">
            <h2 className="text-sm font-semibold text-white">
              Subscription &amp; Refund Policy
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              New accounts include a 30-minute free trial. Monthly subscriptions
              last 30 days. Contact Customer Support for billing assistance.
            </p>
          </div>
        </section>

        <CustomerCare />
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
