"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Cpu, Lock, Mail, User, ArrowRight } from "lucide-react";
import { CustomerCare } from "@/components/CustomerCare";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login" ? { email, password } : { name, email, password }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      router.push("/workspace");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 sm:p-8 shadow-2xl">
      <div className="flex items-center gap-3 mb-6">
        <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center">
          <Cpu className="h-5 w-5 text-white" aria-hidden />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">
            CodeBona <span className="text-cyan-400">AI</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Includes a 30-minute free trial on new accounts
          </p>
        </div>
      </div>

      <div className="flex gap-2 mb-6 bg-[#07070b] p-1 rounded-xl border border-zinc-800" role="tablist" aria-label="Sign in or create account">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`flex-1 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
            mode === "login"
              ? "bg-purple-600/25 text-purple-200 border border-purple-500/40"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`flex-1 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
            mode === "register"
              ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <div>
            <label htmlFor="auth-name" className="block text-xs text-zinc-400 mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" aria-hidden />
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Developer"
                className="w-full rounded-xl border border-zinc-800 bg-[#07070b] pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs text-zinc-400 mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" aria-hidden />
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-zinc-800 bg-[#07070b] pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs text-zinc-400 mb-1.5">
            Password
          </label>
          <div className="relative">
            <Lock className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" aria-hidden />
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-zinc-800 bg-[#07070b] pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
            />
          </div>
          {mode === "register" && (
            <p className="mt-1.5 text-[11px] text-zinc-500">
              At least 6 characters. Your password is hashed — we never store it in plain text.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white transition cursor-pointer disabled:opacity-50"
        >
          {loading
            ? "Please wait..."
            : mode === "login"
            ? "Sign In to Workspace"
            : "Create Account & Start Trial"}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-zinc-800 space-y-3">
        <div className="flex justify-center gap-4 text-xs text-zinc-400">
          <Link href="/guide" className="hover:text-cyan-300">
            How to Use
          </Link>
          <Link href="/security" className="hover:text-cyan-300">
            Security &amp; Privacy
          </Link>
          <Link href="/pricing" className="hover:text-cyan-300">
            Pricing
          </Link>
        </div>
        <CustomerCare compact />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col">
      <SiteNav />
      <main className="flex flex-1 items-center justify-center p-4 py-10">
        <Suspense
          fallback={
            <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#0f1017] p-8 text-center text-sm text-zinc-400" aria-live="polite">
              Loading sign-in…
            </div>
          }
        >
          <AuthForm />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
