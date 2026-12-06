// Measured per-file typing times — the actuals behind the
// "Took …" labels in the Task Library.
//
// There was no per-file actual anywhere in the app before this:
// the server-side task record only stores which recipes are done,
// and the session summary only stores whole-session totals. So
// actuals are recorded locally, in localStorage, by the workspace
// page when a library file finishes typing: wall-clock seconds
// from the first keystroke of that file to its completion,
// including any pauses and breaks the user took mid-file (the
// label says so where it is shown). A file resumed after a reload
// records no actual — the first part of its typing happened in
// an earlier session, so a partial measurement would understate
// it, and the estimate is shown instead.
//
// Keys are `${recipeId}::${filePath}` so Full-mode supporting
// files get their own actuals. Human Mode off is never recorded:
// the file applies instantly, so there is nothing to measure.

import type { CodingLength, TypingSpeed } from "@/types/agent";

export interface ActualTimeRecord {
  /** Wall-clock seconds from first keystroke to file completion. */
  seconds: number;
  /** Characters in the finished file. */
  chars: number;
  speed: TypingSpeed;
  length: CodingLength;
  completedAt: number;
}

export type ActualTimeMap = Record<string, ActualTimeRecord>;

const STORAGE_KEY = "codebona:actual-times-v1";

export function actualTimeKey(recipeId: string, filePath: string): string {
  return `${recipeId}::${filePath}`;
}

/** Load the recorded actuals (empty map when none exist). */
export function loadActualTimes(): ActualTimeMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: ActualTimeMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      const v = value as Partial<ActualTimeRecord>;
      if (
        typeof v.seconds === "number" &&
        typeof v.chars === "number" &&
        typeof v.speed === "string" &&
        typeof v.length === "string" &&
        typeof v.completedAt === "number"
      ) {
        out[key] = v as ActualTimeRecord;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Record one finished file's actual time. Returns the updated
 * map (handy for setState). A later, slower/faster run for the
 * same file overwrites the earlier one — the most recent run is
 * the most relevant.
 */
export function recordActualTime(
  recipeId: string,
  filePath: string,
  seconds: number,
  chars: number,
  speed: TypingSpeed,
  length: CodingLength
): ActualTimeMap {
  const map = loadActualTimes();
  map[actualTimeKey(recipeId, filePath)] = {
    seconds: Math.max(0, Math.round(seconds)),
    chars,
    speed,
    length,
    completedAt: Date.now(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Storage unavailable: the actual just doesn't persist.
    }
  }
  return map;
}
