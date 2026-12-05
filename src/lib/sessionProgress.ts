// Helpers for the Live progress indicator (src/components/ide/LiveProgressBar.tsx).
// Pure functions — no React, no I/O — so they are easy to unit-check.
//
// The time math lives in src/lib/timeEstimates.ts and is shared
// with the Task Library and the session planner: the live ETA
// uses the same calibrated effective typing rates as the
// per-file estimates, so the two never disagree wildly.

import {
  EFFECTIVE_CHARS_PER_SECOND,
  estimateRemainingSeconds,
} from "@/lib/timeEstimates";
import type { TypingSpeed } from "@/types/agent";

/**
 * Effective human typing speed in characters per second —
 * calibrated from the real typing plan, not the nominal WPM
 * (see src/lib/timeEstimates.ts). Slow ≈ 2.0, Natural ≈ 3.5,
 * Fast ≈ 5.1.
 */
export function charsPerSecond(speed: TypingSpeed): number {
  return EFFECTIVE_CHARS_PER_SECOND[speed];
}

/** Seconds left to type `charsLeft` characters at this speed. */
export function estimateSecondsRemaining(
  charsLeft: number,
  speed: TypingSpeed,
  humanMode: boolean
): number {
  return estimateRemainingSeconds(charsLeft, speed, humanMode);
}

/** "12m 34s", "45s", or "1h 5m" — never a raw second count. */
export function formatEta(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** "1,234 / 15,542 chars" style progress label. */
export function formatChars(typed: number, total: number | null): string {
  const t = typed.toLocaleString();
  return total === null ? `${t} chars` : `${t} / ${total.toLocaleString()} chars`;
}

export interface LiveProgress {
  /** "Live" or "Library" / "Demo" — which engine is typing. */
  mode: string;
  /** Title of the step being typed right now. */
  stepTitle: string;
  /** File being typed, if any. */
  filePath: string | null;
  /** 1-indexed step number, or null for Live (steps arrive one at a time). */
  stepIndex: number | null;
  /** Total planned steps, or null for Live. */
  totalSteps: number | null;
  /** Characters typed in the current step. */
  typedChars: number;
  /** Characters in the current step, or null when unknown (Live). */
  totalChars: number | null;
  /** 0-100 for the current step, or null when the total is unknown. */
  stepPercent: number | null;
  /** Estimated seconds left in the current step at the current speed. */
  etaSeconds: number;
  /** Titles of the next queued steps (max 3). */
  queue: string[];
  /** True while the user paused typing (not a work/rest break). */
  paused: boolean;
  /** True while the session is on a work/rest break. */
  onBreak: boolean;
}
