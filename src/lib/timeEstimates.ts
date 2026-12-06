// Per-file time estimates — how long a file takes to type.
//
// One source of truth for every time estimate in the app: the Task
// Library, the session-config planner, and the live progress bar
// (via src/lib/sessionProgress.ts, which delegates here) all use
// the same effective rates, so the library never says "45 min"
// and the live bar a wildly different number once typing starts.
//
// Calibration
// -----------
// The nominal WPM figures (Slow 25, Natural 45, Fast 65, 5 chars
// per word) overstate real throughput: every keystroke is jittered,
// line breaks / punctuation / brackets pause longer, bursts run
// fast, and 1–2% of letters are mistyped and corrected. So the
// rates below are *effective* characters per second, measured by
// summing the real typing plan (`planHumanTyping`, seeded) over
// all 23 long recipes (187,016 chars) at each speed:
//
//   slow:   1.97 cps (median per recipe 1.97, range 1.85–2.15)
//   normal: 3.54 cps (median 3.52, range 3.37–3.87)
//   fast:   5.13 cps (median 5.12, range 4.87–5.53)
//
// Rounded to 2.0 / 3.5 / 5.1. Cross-checked against wall-clock
// observations from browser smoke tests:
// - Landing page, Long (15,521 chars) at Fast: plan 49.3 min,
//   observed 45–50 min. The estimate lands inside the observed
//   range.
// - Short README (183 chars) at Fast: plan ~34 s, but the first
//   smoke test measured ~50 s wall-clock for the file — the extra
//   seconds are session startup, file open, the final Ctrl+S and
//   the save flush, not typing. That is why every file estimate
//   adds PER_FILE_OVERHEAD_SECONDS (10 s): it covers opening the
//   file, the final save keystroke and the save flush. For a long
//   file it is noise (<1%); for a short file it keeps the estimate
//   honest instead of promising 34 s for a ~45 s job.
//
// Estimates are estimates: pauses, work/rest breaks, a reload, or
// an unlucky typo run all make the real time longer. Deliberate
// human mistakes (a slipped identifier, fixed a beat later — see
// humanTyping.ts) are also excluded: each cycle adds only a few
// seconds, roughly one cycle every few dozen lines, so under ~1%
// on a long file and inside the calibration margin above. Nothing in
// this module ever presents an estimate as a measured time —
// callers label estimates "est." and measured times "took".

import type { TypingSpeed } from "@/types/agent";

/**
 * Effective characters per second at each Human Mode speed,
 * calibrated from the real typing plan (see the header comment).
 * This is deliberately lower than the nominal WPM rate:
 * nominal Fast is 65 × 5 / 60 ≈ 5.4 cps, effective is 5.1.
 */
export const EFFECTIVE_CHARS_PER_SECOND: Record<TypingSpeed, number> = {
  slow: 2.0,
  normal: 3.5,
  fast: 5.1,
};

/**
 * Fixed seconds added to every per-file estimate: opening the
 * file, the final Ctrl+S and the save flush. Calibrated from the
 * Short README observation above (plan ~34 s, wall-clock ~50 s).
 */
export const PER_FILE_OVERHEAD_SECONDS = 10;

export function effectiveCharsPerSecond(speed: TypingSpeed): number {
  return EFFECTIVE_CHARS_PER_SECOND[speed];
}

/**
 * Estimated seconds to type a file of `chars` characters at
 * `speed` with Human Mode on. Human Mode off applies the file
 * instantly, so the estimate is 0 ("Instant"). An empty file
 * takes no time at either setting.
 */
export function estimateFileSeconds(
  chars: number,
  speed: TypingSpeed,
  humanMode: boolean
): number {
  if (!humanMode || chars <= 0) return 0;
  return (
    Math.round(chars / EFFECTIVE_CHARS_PER_SECOND[speed]) +
    PER_FILE_OVERHEAD_SECONDS
  );
}

/**
 * Estimated seconds left to type `charsLeft` characters at
 * `speed`. Used by the live progress bar: same effective rate as
 * the library estimates, so the two agree. The per-file overhead
 * is *not* added here — most of it (opening the file) is already
 * spent once typing has started, and the remaining save is a few
 * seconds at most, so the live ETA and the library estimate for
 * the same file agree to within ~10 s.
 */
export function estimateRemainingSeconds(
  charsLeft: number,
  speed: TypingSpeed,
  humanMode: boolean
): number {
  if (!humanMode || charsLeft <= 0) return 0;
  return Math.ceil(charsLeft / EFFECTIVE_CHARS_PER_SECOND[speed]);
}

/** Estimated seconds to type several files, one after another. */
export function estimateFilesSeconds(
  files: { chars: number }[],
  speed: TypingSpeed,
  humanMode: boolean
): number {
  return files.reduce(
    (total, f) => total + estimateFileSeconds(f.chars, speed, humanMode),
    0
  );
}

/**
 * Human-readable duration for planning: "35 s", "45 min",
 * "1 h 20 min", "2 h". Rounded to the nearest minute above a
 * minute — planning does not need second precision. 0 means
 * instant (Human Mode off).
 */
export function formatEstimateDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s === 0) return "Instant";
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} h` : `${h} h ${rem} min`;
}
