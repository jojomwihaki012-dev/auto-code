"use client";

import React from "react";
import { Mail, MessageCircle } from "lucide-react";

const SUPPORT_EMAIL = "loggypay9@gmail.com";
const EMAIL_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
  "CodeBona AI Customer Support"
)}`;
const WHATSAPP_HREF = `https://wa.me/254701265762?text=${encodeURIComponent(
  "Hello CodeBona AI Customer Support. I need help with my account."
)}`;

export function CustomerCare({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-2xl border border-zinc-800 bg-[#0f1017] ${
        compact ? "p-4" : "p-6"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-sm font-semibold text-white">
            Customer Care &amp; Support
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Need help with your account, trial, or M-Pesa subscription? Reach us
            directly at <span className="text-zinc-200">{SUPPORT_EMAIL}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={EMAIL_HREF}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition"
          >
            <Mail className="h-3.5 w-3.5 text-cyan-400" />
            Contact Customer Support
          </a>
          <a
            href={WHATSAPP_HREF}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_14px_rgba(16,185,129,0.25)] transition"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp Support
          </a>
        </div>
      </div>
    </div>
  );
}
