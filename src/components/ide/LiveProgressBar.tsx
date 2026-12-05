"use client";

import { Clock, Pause, Coffee } from "lucide-react";
import {
  formatChars,
  formatEta,
  type LiveProgress,
} from "@/lib/sessionProgress";

/**
 * Live progress bar for an in-progress coding step.
 *
 * Shows the current step, how many characters have been typed out
 * of the step total, a progress bar, the estimated time remaining
 * at the current human-typing speed, and the next queued steps —
 * so a large Live step that types for minutes at Slow speed is
 * never a silent wait. Rendered in the normal workspace only:
 * the workspace page does not render it while code-only mode is
 * active, so it never puts words on the code-only screen.
 */
export function LiveProgressBar({ progress }: { progress: LiveProgress }) {
  const { stepPercent } = progress;
  return (
    <div
      role="status"
      aria-label={`Coding progress: ${progress.stepTitle}`}
      className="mx-3 mt-2 rounded-xl border border-zinc-800 bg-[#0b0c12] px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="font-medium text-zinc-100 truncate max-w-[60vw]">
          {progress.mode === "Live" ? "Live step" : "Typing"}{" "}
          {progress.stepIndex !== null && progress.totalSteps !== null
            ? `· ${progress.stepIndex}/${progress.totalSteps}`
            : ""}
          {": "}
          {progress.stepTitle}
        </span>
        {progress.filePath && (
          <span className="font-mono text-zinc-400 truncate max-w-[40vw]">
            {progress.filePath}
          </span>
        )}
        <span className="text-zinc-400">
          {formatChars(progress.typedChars, progress.totalChars)}
        </span>
        {progress.paused ? (
          <span className="inline-flex items-center gap-1 text-amber-300">
            <Pause className="h-3 w-3" /> Paused
          </span>
        ) : progress.onBreak ? (
          <span className="inline-flex items-center gap-1 text-cyan-300">
            <Coffee className="h-3 w-3" /> On break — resumes automatically
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-zinc-400">
            <Clock className="h-3 w-3" />
            {progress.etaSeconds <= 0
              ? "Finishing…"
              : `~${formatEta(progress.etaSeconds)} left`}
          </span>
        )}
      </div>
      <div
        className="mt-1.5 h-1.5 rounded-full bg-zinc-800 overflow-hidden"
        role="progressbar"
        aria-valuenow={stepPercent === null ? undefined : Math.round(stepPercent)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            stepPercent === null
              ? "w-1/3 bg-cyan-500/70 animate-pulse"
              : "bg-gradient-to-r from-purple-500 to-cyan-500"
          }`}
          style={stepPercent === null ? undefined : { width: `${stepPercent}%` }}
        />
      </div>
      {progress.queue.length > 0 && (
        <p className="mt-1 truncate text-[11px] text-zinc-500">
          Up next: {progress.queue.join(" · ")}
        </p>
      )}
    </div>
  );
}
