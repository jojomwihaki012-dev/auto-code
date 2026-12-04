import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  FolderSync,
  GraduationCap,
  Lightbulb,
  MonitorPlay,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
  Wallet,
  Zap,
} from "lucide-react";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { IdePreview } from "@/components/marketing/IdePreview";

export const metadata: Metadata = {
  title: "CodeBona AI — Autonomous Coding Workspace",
  description:
    "Describe what you want to build and let CodeBona AI plan it, write the code, run it, and preview it live. Start with a 30-minute free trial — KES 1,500/month after that, payable with M-Pesa.",
};

const FEATURES = [
  {
    icon: Bot,
    title: "Autonomous coding agent",
    desc: "Describe your project in plain language. The agent plans the build, writes files step by step, and keeps working through your task list.",
  },
  {
    icon: MonitorPlay,
    title: "Live website preview",
    desc: "Every change renders in a live browser preview — desktop and mobile — so you see the app as it's being built, not after.",
  },
  {
    icon: Timer,
    title: "Timed work & rest sessions",
    desc: "Focused coding intervals with scheduled breaks (60 minutes of work, 3 minutes of rest by default). Sessions from 90 minutes to 10 hours.",
  },
  {
    icon: FolderSync,
    title: "VS Code Bridge & folder sync",
    desc: "Sync generated files to a folder on your own computer and watch VS Code update live, or connect the VS Code WebSocket bridge.",
  },
  {
    icon: Code2,
    title: "Real editor, real files",
    desc: "A full Monaco code editor, file explorer, and terminal. Your work autosaves to your account and exports as a .zip any time.",
  },
  {
    icon: Wallet,
    title: "M-Pesa payments",
    desc: "Pay the KES 1,500 monthly subscription with M-Pesa STK Push, or submit a Paybill/Till receipt manually for admin verification.",
  },
];

const STEPS = [
  {
    n: "01",
    icon: Lightbulb,
    title: "Describe your project",
    desc: "Create an account, then tell CodeBona AI what website or app you want — a landing page, dashboard, store, or something else entirely.",
  },
  {
    n: "02",
    icon: Rocket,
    title: "Start a coding session",
    desc: "Pick a duration and work/rest intervals, then press Start Coding. The agent picks the first task and begins writing code immediately.",
  },
  {
    n: "03",
    icon: Eye,
    title: "Watch it take shape",
    desc: "Follow the AI activity feed, terminal, and live preview as files are created, tested, and refined — then download your finished project.",
  },
];

const MODES = [
  {
    badge: "Live Agent",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    title: "Live AI agent",
    desc: "When a Gemini API key is configured on the server, the agent plans and writes real project files with the Gemini model, runs permitted commands, and saves progress.",
  },
  {
    badge: "Library Agent",
    badgeClass: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    title: "Library Agent — no API key needed",
    desc: "Out of the box, CodeBona AI works from a built-in library of 23 coding recipes and 11 templates, matched to your task by keyword. It writes real files to your workspace.",
  },
  {
    badge: "Demo Mode",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    title: "Demo Mode",
    desc: "With no API key and no matching recipe, the workspace runs a simulated session so you can explore the editor, timer, and preview before committing.",
  },
];

const FAQS = [
  {
    q: "What do I get in the 30-minute free trial?",
    a: "Every new account gets one 30-minute free trial, starting the first time you click Start Coding. You get the full autonomous workspace — editor, terminal, live preview, VS Code sync, and project saving — for the whole 30 minutes.",
  },
  {
    q: "How much does CodeBona AI cost after the trial?",
    a: "KES 1,500 for 30 days of full access. You pay with M-Pesa: either an automatic STK Push to your phone, or a manual Paybill/Till payment whose receipt an admin verifies.",
  },
  {
    q: "Do I need to know how to code?",
    a: "No. You describe what you want in plain language and the agent writes the code. If you do know how to code, you can follow along in the editor, upload your own files for the agent to retype, and export everything as a .zip.",
  },
  {
    q: "What can the agent build?",
    a: "Websites and web apps are the focus — landing pages, dashboards, contact pages, FAQs, dark mode, tabs, modals, and more. The built-in library covers 23 recipes across HTML, CSS, JavaScript, TypeScript, React, Python, Java, SQL, and more, and the Live Agent can go further.",
  },
  {
    q: "Is my code private?",
    a: "Yes. Projects are saved per account in an isolated workspace, passwords are hashed with per-user salts, sessions use signed httpOnly cookies, and M-Pesa credentials never leave the server. See the Security & Privacy page for details.",
  },
  {
    q: "What happens when my trial or subscription ends?",
    a: "Coding sessions stop and you'll be asked to subscribe on the Pricing page. Your saved projects stay on your account, and access returns as soon as a payment is verified.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 overflow-x-clip">
      <SiteNav />

      {/* ---------- Hero ---------- */}
      <section className="hero-glow relative">
        <div className="hero-grid absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="eyebrow">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              Autonomous AI coding workspace
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl">
              Describe it.
              <br />
              <span className="gradient-text">Watch it get built.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              CodeBona AI plans your project, writes the code file by file,
              runs it, and previews it live — in timed, focused sessions.
              No setup, no API key required to start.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/login?mode=register" className="btn-primary w-full sm:w-auto">
                Start your free 30-minute trial
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/workspace" className="btn-secondary w-full sm:w-auto">
                Open the workspace
              </Link>
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              No card required for the trial · KES 1,500/month after · Pay with M-Pesa
            </p>
          </div>

          {/* Product preview */}
          <div className="mx-auto mt-14 max-w-5xl">
            <IdePreview />
            <p className="mt-3 text-center text-xs text-zinc-500">
              Illustrated preview of the workspace — editor, AI activity feed, and terminal.
            </p>
          </div>

          {/* Stats — all factual, from the product itself */}
          <dl className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { value: "30 min", label: "Free trial on every new account" },
              { value: "KES 1,500", label: "Per 30 days, via M-Pesa" },
              { value: "23", label: "Coding recipes in the built-in library" },
              { value: "90 min – 10 h", label: "Session lengths, your choice" },
            ].map((stat) => (
              <div key={stat.label} className="saas-card px-5 py-4 text-center">
                <dt className="sr-only">{stat.label}</dt>
                <dd className="text-2xl font-bold text-white">{stat.value}</dd>
                <dd className="mt-1 text-xs leading-snug text-zinc-400">{stat.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- Built for ---------- */}
      <section aria-label="Who CodeBona AI is for" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">Built for</span>
          {["Beginners", "Students", "Developers", "Entrepreneurs", "Small teams"].map((who) => (
            <span key={who} className="rounded-full border border-zinc-800 bg-[#0f1017] px-3.5 py-1.5 text-xs font-medium text-zinc-300">
              {who}
            </span>
          ))}
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" aria-labelledby="features-heading" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="eyebrow"><Zap className="h-3.5 w-3.5" aria-hidden /> Features</span>
          <h2 id="features-heading" className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Everything you need to ship an idea
          </h2>
          <p className="mt-3 text-base leading-relaxed text-zinc-400">
            One workspace that takes you from a sentence to a running,
            previewable application — and hands you the files at the end.
          </p>
        </div>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="saas-card-hover p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/25 to-cyan-500/25 border border-violet-500/20">
                <f.icon className="h-5 w-5 text-cyan-300" aria-hidden />
              </span>
              <h3 className="mt-4 text-base font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{f.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section aria-labelledby="how-heading" className="border-y border-zinc-800/70 bg-[#0b0c12]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="eyebrow"><Rocket className="h-3.5 w-3.5" aria-hidden /> How it works</span>
            <h2 id="how-heading" className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              From idea to working app in three steps
            </h2>
          </div>
          <ol className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="saas-card relative p-6">
                <span className="font-mono text-xs font-semibold text-cyan-400">{s.n}</span>
                <span className="mt-3 flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/80">
                  <s.icon className="h-5 w-5 text-violet-300" aria-hidden />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{s.desc}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 flex items-start gap-2 text-sm text-zinc-400">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden />
            Sessions run on a work/rest rhythm — 60 minutes of coding, then a
            3-minute break, on repeat — so long builds stay sustainable.
          </p>
        </div>
      </section>

      {/* ---------- Agent modes ---------- */}
      <section aria-labelledby="modes-heading" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="eyebrow"><Bot className="h-3.5 w-3.5" aria-hidden /> Three ways to build</span>
          <h2 id="modes-heading" className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            The right agent for the job
          </h2>
          <p className="mt-3 text-base leading-relaxed text-zinc-400">
            CodeBona AI automatically uses the best agent available — and
            always tells you which one is running.
          </p>
        </div>
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {MODES.map((m) => (
            <article key={m.title} className="saas-card p-6">
              <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${m.badgeClass}`}>
                {m.badge}
              </span>
              <h3 className="mt-4 text-base font-semibold text-white">{m.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{m.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ---------- Pricing teaser ---------- */}
      <section aria-labelledby="pricing-heading" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="saas-card overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-2">
            <div className="p-8 sm:p-10">
              <span className="eyebrow"><Wallet className="h-3.5 w-3.5" aria-hidden /> Pricing</span>
              <h2 id="pricing-heading" className="mt-4 text-3xl font-bold tracking-tight text-white">
                Try it free. Pay with M-Pesa when you&apos;re ready.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                Start with a 30-minute free trial — full workspace, no card.
                When you&apos;re ready for more, KES 1,500 unlocks 30 days of
                unlimited sessions.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
                {[
                  "Full autonomous coding workspace",
                  "Live preview, editor & terminal",
                  "VS Code Bridge & Local Folder Sync",
                  "Project autosave & .zip export",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/login?mode=register" className="btn-primary">
                  Start free trial <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link href="/pricing" className="btn-secondary">
                  See full pricing
                </Link>
              </div>
            </div>
            <div className="flex flex-col justify-center gap-4 border-t border-zinc-800 bg-[#0b0c12] p-8 sm:p-10 lg:border-l lg:border-t-0">
              <div className="rounded-xl border border-zinc-800 bg-[#07070b] p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Free trial</p>
                <p className="mt-2 text-3xl font-bold text-white">KES 0 <span className="text-sm font-normal text-zinc-400">/ 30 minutes</span></p>
                <p className="mt-1 text-xs text-zinc-400">One trial per new account. Starts when you first press Start Coding.</p>
              </div>
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-cyan-300">Monthly Pro</p>
                <p className="mt-2 text-3xl font-bold text-white">KES 1,500 <span className="text-sm font-normal text-zinc-400">/ 30 days</span></p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                  <Smartphone className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
                  M-Pesa STK Push or manual Paybill/Till payment
                </p>
              </div>
              <p className="flex items-start gap-2 text-xs leading-relaxed text-zinc-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden />
                Subscriptions activate only after verified payment. Questions?
                Reach support on WhatsApp or email.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section aria-labelledby="faq-heading" className="mx-auto max-w-4xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="eyebrow"><GraduationCap className="h-3.5 w-3.5" aria-hidden /> FAQ</span>
          <h2 id="faq-heading" className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Frequently asked questions
          </h2>
        </div>
        <div className="mt-10 space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="saas-card group px-6 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between gap-4 text-sm font-semibold text-white">
                {f.q}
                <span className="shrink-0 text-lg font-normal text-zinc-500 transition group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">{f.a}</p>
            </details>
          ))}
        </div>
        <div className="mt-12 rounded-2xl border border-violet-500/30 bg-gradient-to-r from-violet-600/20 via-[#0f1017] to-cyan-500/20 p-8 text-center sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Your next project starts with one sentence.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
            Create a free account and describe what you want to build. Your
            30-minute trial starts when you press Start Coding.
          </p>
          <Link href="/login?mode=register" className="btn-primary mt-6">
            Create free account <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
