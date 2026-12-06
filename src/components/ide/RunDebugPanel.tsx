"use client";

import { useRef } from "react";
import { Bug, FlaskConical, Hammer, Type } from "lucide-react";
import type { TerminalLine } from "@/types/agent";

/**
 * RunDebugPanel — the Run & Debug sidebar view. There is no debugger
 * backend in this app (no breakpoints, no debug adapter), so this
 * panel is honest about that: it offers the three real checks that
 * run through the allow-listed /api/agent/command endpoint (Run Tests,
 * Build Project, Type Check) and shows their recent output. It never
 * claims a debug session exists.
 *
 * Normal-workspace UI only: rendered inside the {!codeOnlyActive}
 * gate in page.tsx. No typing indicators.
 */
export interface RunDebugPanelProps {
  onRunTests: () => void;
  onBuildProject: () => void;
  onTypeCheck: () => void;
  /** True while one of the checks is running. */
  commandBusy?: boolean;
  /** Recent check output (most recent last). */
  outputLines?: TerminalLine[];
  /** True while a coding session is active. */
  isSessionActive?: boolean;
}

export function RunDebugPanel({
  onRunTests,
  onBuildProject,
  onTypeCheck,
  commandBusy = false,
  outputLines = [],
  isSessionActive = false,
}: RunDebugPanelProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const action = (
    label: string,
    hint: string,
    icon: React.ReactNode,
    onClick: () => void,
  ) => (
    <button
      type="button"
      disabled={commandBusy}
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded border border-[#3c3c3c] px-3 py-2 text-left text-xs text-[#cccccc] hover:border-[#007acc] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
    >
      {icon}
      <span className="flex-1">{label}</span>
      <span className="font-mono text-[10px] text-[#858585]">{hint}</span>
    </button>
  );

  const recent = outputLines.slice(-30);

  return (
    <aside className="flex h-full w-full flex-col bg-[#252526] text-[#cccccc] select-none">
      <div className="flex items-center justify-between border-b border-[#3c3c3c] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider">
          Run and Debug
        </span>
      </div>

      <div className="flex flex-col gap-2 px-3 py-3">
        {action(
          "Run Tests",
          "npm test",
          <FlaskConical className="h-3.5 w-3.5 shrink-0 text-emerald-400" />,
          onRunTests,
        )}
        {action(
          "Build Project",
          "npm run build",
          <Hammer className="h-3.5 w-3.5 shrink-0 text-sky-400" />,
          onBuildProject,
        )}
        {action(
          "Type Check",
          "npx tsc --noEmit",
          <Type className="h-3.5 w-3.5 shrink-0 text-amber-300" />,
          onTypeCheck,
        )}
        <p className="text-[11px] leading-relaxed text-[#858585]">
          {commandBusy
            ? "A check is running — output appears below and in the Terminal tab."
            : isSessionActive
              ? "Checks run against the workspace allow-list; results appear below and in the Terminal tab."
              : "No debug session is running — there is no debugger backend. These checks run the allow-listed workspace commands and report their real exit code."}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#3c3c3c] p-3 font-mono text-xs">
        {recent.length === 0 ? (
          <p className="flex items-start gap-2 text-[#858585]">
            <Bug className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            No checks run yet in this session.
          </p>
        ) : (
          <div className="space-y-1">
            {recent.map((line) => (
              <div key={line.id} className="flex items-start gap-2 leading-relaxed">
                <span className="shrink-0 text-[#858585] select-none">
                  [{line.timestamp}]
                </span>
                <span
                  className={
                    line.type === "command"
                      ? "text-cyan-300 font-semibold"
                      : line.type === "success"
                        ? "text-emerald-400"
                        : line.type === "stderr"
                          ? "text-rose-400"
                          : line.type === "info"
                            ? "text-purple-300"
                            : "text-[#cccccc]"
                  }
                >
                  {line.text}
                </span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </aside>
  );
}
