import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Cpu, BookOpen, ArrowRight } from "lucide-react";
import { CustomerCare } from "@/components/CustomerCare";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = {
  title: "How to Use CodeBona AI",
  description:
    "Nine steps from creating an account to shipping your first project with CodeBona AI — free trial, autonomous coding sessions, and M-Pesa subscription.",
};

const STEPS = [
  {
    step: "STEP 1",
    title: "Create an account",
    desc: "Register using your email address and password.",
  },
  {
    step: "STEP 2",
    title: "Start your free trial",
    desc: "New users receive a 30-minute free trial.",
  },
  {
    step: "STEP 3",
    title: "Describe your project",
    desc: "Tell CodeBona AI what website, application, or software you want to build.",
  },
  {
    step: "STEP 4",
    title: "Start coding",
    desc: "Click the Start Coding button to open the clean full-screen coding editor.",
  },
  {
    step: "STEP 5",
    title: "Watch the AI work",
    desc: "The AI writes code, runs the project, opens the live browser preview, analyses the result, detects problems, and continues improving the application.",
  },
  {
    step: "STEP 6",
    title: "Save your projects",
    desc: "Your code and projects are automatically saved to your account.",
  },
  {
    step: "STEP 7",
    title: "Continue using the platform",
    desc: "After the free trial expires, choose a monthly subscription and pay using M-Pesa.",
  },
  {
    step: "STEP 8",
    title: "Manage your account",
    desc: "Users can sign in, log out, access saved projects, and view their subscription status.",
  },
  {
    step: "STEP 9",
    title: "Get help",
    desc: "Contact customer support through WhatsApp or loggypay9@gmail.com.",
  },
];

export default function GuidePage() {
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
            <Link href="/pricing" className="text-zinc-400 hover:text-cyan-300">
              Pricing
            </Link>
            <Link href="/security" className="text-zinc-400 hover:text-cyan-300">
              Security &amp; Privacy
            </Link>
          </div>
        </div>

        {/* Website Description */}
        <section className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center">
              <Cpu className="h-5 w-5 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">
              About CodeBona <span className="text-cyan-400">AI</span>
            </h1>
          </div>
          <div className="space-y-3 text-sm text-zinc-300 leading-relaxed">
            <p>
              CodeBona AI is an intelligent AI-powered coding platform designed
              to help users create, develop, test, and improve websites and
              software applications.
            </p>
            <p>
              With CodeBona AI, users can describe what they want to build and
              let the AI assist with planning, writing code, running
              applications, analysing browser previews, detecting errors, and
              improving the final result.
            </p>
            <p>
              The platform provides an integrated coding workspace with a clean
              full-screen editor, live browser preview, autonomous development
              tools, project saving, and user account management.
            </p>
            <p>
              CodeBona AI is designed for beginners, students, developers,
              entrepreneurs, and anyone who wants to turn ideas into working
              digital projects.
            </p>
            <p className="text-cyan-300 font-medium">
              Start with a 30-minute free trial, explore the coding experience,
              and upgrade to a monthly subscription for continued full access.
            </p>
          </div>
        </section>

        {/* How to Use CodeBona AI */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-purple-400" />
            <h2 className="text-xl font-bold text-white">
              How to Use CodeBona AI
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-2"
              >
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-cyan-400">
                  {item.step}
                </span>
                <h3 className="text-sm font-semibold text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        <CustomerCare />

        <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-r from-violet-600/15 to-cyan-500/15 p-6 text-center">
          <h2 className="text-lg font-bold text-white">Ready to build something?</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create a free account — your 30-minute trial starts when you press Start Coding.
          </p>
          <Link href="/login?mode=register" className="btn-primary mt-4">
            Create free account <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
