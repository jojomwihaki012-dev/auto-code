"use client";

import { CheckCircle2, FileCode2, Clock, ListChecks, X } from "lucide-react";
import { formatDuration } from "@/hooks/useCodingSession";

export interface SessionSummaryData {
  filesDone: number;
  charsTyped: number;
  tasksDone: number;
  elapsedSeconds: number;
  taskTitle: string | null;
}

interface SessionSummaryProps {
  open: boolean;
  summary: SessionSummaryData | null;
  onClose: () => void;
  onStartNew: () => void;
}

/**
 * Session summary: when a coding session completes (or is stopped
 * after doing real work), show what it actually produced — files
 * finished, characters typed, tasks completed, time spent — instead
 * of just going quiet. Normal workspace only; never in code-only
 * mode, where no words are on screen.
 */
export function SessionSummary({
  open,
  summary,
  onClose,
  onStartNew,
}: SessionSummaryProps) {
  if (!open || !summary) return null;
  const stats = [
    {
      icon: FileCode2,
      label: "Files completed",
      value: String(summary.filesDone),
    },
    {
      icon: ListChecks,
      label: "Tasks completed",
      value: String(summary.tasksDone),
    },
    {
      icon: Clock,
      label: "Time coding",
      value: formatDuration(summary.elapsedSeconds),
    },
  ];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Session summary"
      className="fixed inset-0 z-50 flex items-center justify-center px-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />
      <div className="relative w-full max-w-md rounded-xl border border-zinc-700 bg-[#0b0c12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Session complete
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session summary"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-4 py-3">
          {summary.taskTitle && (
            <p className="text-sm text-zinc-300 truncate" title={summary.taskTitle}>
              {summary.taskTitle}
            </p>
          )}
          <div className="mt-3 grid grid-cols-3 gap-2">
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2.5 text-center"
              >
                <s.icon className="mx-auto h-4 w-4 text-purple-400" />
                <p className="mt-1 text-base font-semibold text-zinc-100">
                  {s.value}
                </p>
                <p className="text-[11px] text-zinc-500">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-zinc-400">
            {summary.charsTyped.toLocaleString()} characters typed in this
            session. Your workspace was saved.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-zinc-800 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
          >
            Review files
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartNew();
            }}
            className="rounded-lg bg-gradient-to-r from-purple-600 to-cyan-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:from-purple-500 hover:to-cyan-500 cursor-pointer"
          >
            Start a new session
          </button>
        </div>
      </div>
    </div>
  );
}
