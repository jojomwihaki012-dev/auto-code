import React from "react";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";

/**
 * Static, clearly illustrative preview of the CodeBona AI workspace.
 * It is a styled mock-up of the real product UI (editor, activity feed,
 * terminal), not a screenshot — no live data is shown.
 */
export function IdePreview() {
  return (
    <div
      role="img"
      aria-label="Illustration of the CodeBona AI workspace: a code editor with an AI activity feed and terminal"
      className="overflow-hidden rounded-2xl border border-zinc-700/80 bg-[#0b0c12] text-left shadow-[0_30px_80px_-20px_rgba(139,92,246,0.45)]"
    >
      {/* Window chrome */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2.5">
        <div className="flex shrink-0 items-center gap-1.5" aria-hidden>
          <span className="h-3 w-3 rounded-full bg-rose-500/80" />
          <span className="h-3 w-3 rounded-full bg-amber-400/80" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
        </div>
        <p className="min-w-0 flex-1 truncate text-center font-mono text-[11px] text-zinc-500">
          codebona — src/components/App.tsx
        </p>
        <span className="mock-pulse inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          AI WRITING
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_280px]">
        {/* Editor mock */}
        <div className="min-w-0 border-b border-zinc-800 p-4 font-mono text-[12px] leading-6 md:border-b-0 md:border-r">
          <p><span className="text-violet-400">import</span> <span className="text-zinc-200">React</span> <span className="text-violet-400">from</span> <span className="text-emerald-300">&quot;react&quot;</span><span className="text-zinc-500">;</span></p>
          <p>&nbsp;</p>
          <p><span className="text-violet-400">export function</span> <span className="text-cyan-300">Dashboard</span><span className="text-zinc-300">() {"{"}</span></p>
          <p>&nbsp;&nbsp;<span className="text-violet-400">return</span> <span className="text-zinc-300">(</span></p>
          <p>&nbsp;&nbsp;&nbsp;&nbsp;<span className="text-zinc-500">&lt;</span><span className="text-cyan-300">main</span> <span className="text-amber-300">className</span><span className="text-zinc-300">=</span><span className="text-emerald-300">&quot;min-h-screen bg-slate-950&quot;</span><span className="text-zinc-500">&gt;</span></p>
          <p>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span className="text-zinc-500">&lt;</span><span className="text-cyan-300">h1</span><span className="text-zinc-500">&gt;</span><span className="text-zinc-200">Your analytics, live</span><span className="text-zinc-500">&lt;/</span><span className="text-cyan-300">h1</span><span className="text-zinc-500">&gt;</span></p>
          <p>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span className="text-zinc-500">&lt;</span><span className="text-cyan-300">Chart</span> <span className="text-amber-300">data</span><span className="text-zinc-300">=</span><span className="text-zinc-500">{"{"}</span><span className="text-zinc-200">realtime</span><span className="text-zinc-500">{"}"}</span> <span className="text-zinc-500">/&gt;</span></p>
          <p>&nbsp;&nbsp;&nbsp;&nbsp;<span className="text-zinc-500">&lt;/</span><span className="text-cyan-300">main</span><span className="text-zinc-500">&gt;</span></p>
          <p>&nbsp;&nbsp;<span className="text-zinc-300">);</span></p>
          <p><span className="text-zinc-300">{"}"}</span><span className="mock-cursor ml-1 inline-block h-4 w-[7px] translate-y-0.5 bg-cyan-400" /></p>
          <div className="mt-4 border-t border-zinc-800/80 pt-3 font-mono text-[11px] text-zinc-500">
            <p><span className="text-cyan-300">$ codebona start --task &quot;analytics dashboard&quot;</span></p>
            <p><span className="text-emerald-400">✓ Created src/components/App.tsx</span></p>
            <p><span className="text-zinc-400">✓ Preview updated — 68% complete</span></p>
          </div>
        </div>

        {/* Activity mock */}
        <div className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            AI Activity
          </p>
          <ul className="mt-3 space-y-3 text-xs">
            <li className="flex items-start gap-2 text-zinc-300">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden />
              <span>Planned dashboard layout &amp; charts</span>
            </li>
            <li className="flex items-start gap-2 text-zinc-300">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden />
              <span>Created App.tsx with dark mode</span>
            </li>
            <li className="flex items-start gap-2 text-cyan-200">
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-cyan-400" aria-hidden />
              <span>Adding responsive layout…</span>
            </li>
            <li className="flex items-start gap-2 text-zinc-500">
              <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>Run checks &amp; fix errors</span>
            </li>
          </ul>
          <div className="mt-5">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Session progress</span>
              <span className="font-mono text-cyan-300">68%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
              <div className="mock-progress h-full rounded-full bg-gradient-to-r from-violet-500 via-cyan-400 to-emerald-400" />
            </div>
            <p className="mt-3 rounded-lg border border-zinc-800 bg-[#07070b] px-3 py-2 font-mono text-[11px] text-zinc-400">
              Next break in <span className="text-zinc-200">42:18</span> · Work 60m / Rest 3m
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
