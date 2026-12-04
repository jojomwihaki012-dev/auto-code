"use client";

import React from "react";
import Link from "next/link";
import { Cpu, Mail, MessageCircle } from "lucide-react";

const SUPPORT_EMAIL = "loggypay9@gmail.com";

export function SiteFooter() {
  // NOTE: no dynamic year here — with Cache Components enabled, reading
  // `new Date()` during prerender (or in an effect just to set state) is
  // an error, and a hardcoded year would go stale.
  return (
    <footer className="border-t border-zinc-800/80 bg-[#0b0c12]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500">
                <Cpu className="h-5 w-5 text-white" aria-hidden />
              </span>
              <span className="text-base font-bold tracking-tight text-white">
                CodeBona <span className="text-cyan-400">AI</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-400">
              An autonomous AI coding workspace. Describe what you want to
              build — CodeBona AI writes the code, runs it, and previews it
              live.
            </p>
          </div>

          <nav aria-label="Product">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/workspace" className="text-zinc-400 hover:text-white">Workspace</Link></li>
              <li><Link href="/pricing" className="text-zinc-400 hover:text-white">Pricing</Link></li>
              <li><Link href="/guide" className="text-zinc-400 hover:text-white">How it works</Link></li>
              <li><Link href="/login?mode=register" className="text-zinc-400 hover:text-white">Start free trial</Link></li>
            </ul>
          </nav>

          <nav aria-label="Trust and legal">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Trust &amp; legal
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/security" className="text-zinc-400 hover:text-white">Security &amp; Privacy</Link></li>
              <li><Link href="/security#privacy" className="text-zinc-400 hover:text-white">Privacy Policy</Link></li>
              <li><Link href="/security#terms" className="text-zinc-400 hover:text-white">Terms of Service</Link></li>
              <li><Link href="/security#refunds" className="text-zinc-400 hover:text-white">Subscription &amp; Refunds</Link></li>
            </ul>
          </nav>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Support
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("CodeBona AI Customer Support")}`}
                  className="inline-flex items-center gap-2 text-zinc-400 hover:text-white"
                >
                  <Mail className="h-4 w-4 text-cyan-400" aria-hidden /> {SUPPORT_EMAIL}
                </a>
              </li>
              <li>
                <a
                  href="https://wa.me/254701265762?text=Hello%20CodeBona%20AI%20Customer%20Support.%20I%20need%20help%20with%20my%20account."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-zinc-400 hover:text-white"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400" aria-hidden /> WhatsApp Support
                </a>
              </li>
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-zinc-500">
              30-minute free trial on every new account. Monthly subscription
              KES 1,500, payable with M-Pesa.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-zinc-800 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <p>© CodeBona AI. All rights reserved.</p>
          <p>Built for beginners, students, developers &amp; entrepreneurs.</p>
        </div>
      </div>
    </footer>
  );
}
