// Helpers for the Live progress indicator (src/components/ide/LiveProgressBar.tsx).
// Pure functions — no React, no I/O — so they are easy to unit-check.

import { HUMAN_TYPING_PRESETS } from "@/lib/humanTyping";
import type { TypingSpeed } from "@/types/agent";

/** Human typing speed in characters per second: ~5 chars per word. */
export function charsPerSecond(speed: TypingSpeed): number {
  return (HUMAN_TYPING_PRESETS[speed].wpm * 5) / 60;
}

/** Seconds left to type `charsLeft` characters at this speed. */
export function estimateSecondsRemaining(
  charsLeft: number,
  speed: TypingSpeed,
  humanMode: boolean
): number {
  if (!humanMode) return 0; // Instant apply — no wait.
  const cps = charsPerSecond(speed);
  if (cps <= 0) return 0;
  return Math.max(0, Math.ceil(charsLeft / cps));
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
