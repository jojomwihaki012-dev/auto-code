import React from "react";
import Link from "next/link";
import { Cpu } from "lucide-react";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col">
      <SiteNav />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-cyan-500">
          <Cpu className="h-7 w-7 text-white" aria-hidden />
        </span>
        <p className="mt-6 font-mono text-sm text-cyan-400">404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
          This page doesn&apos;t exist
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
          The link you followed may be broken, or the page may have moved.
          Head back to the workspace or the home page to keep building.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/workspace" className="btn-primary">
            Open the workspace
          </Link>
          <Link href="/" className="btn-secondary">
            Go to home page
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
