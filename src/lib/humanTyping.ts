/**
 * Human typing engine — simulates how a person types, not how an AI
 * pastes text.
 *
 * How it works
 * ------------
 * - Text is typed character by character, never pasted in one block.
 * - Delays are *variable*: a base delay per keystroke (derived from
 *   words-per-minute) is jittered on every key, with short fast bursts
 *   and longer pauses at line breaks, punctuation and brackets, plus an
 *   occasional longer "thinking" pause at statement boundaries.
 * - Typos are rare (~1–2% of letters) and always corrected: a wrong
 *   neighbouring key is typed, noticed after a short pause, deleted
 *   with Backspace, and the correct character is typed. The planned
 *   event stream therefore always ends with exactly the intended text.
 * - Newlines are produced as Enter presses and indentation is typed
 *   out as spaces, exactly as it appears in the source text, so the
 *   final content is byte-for-byte the intended code.
 *
 * The engine is split in two so both uses stay honest and testable:
 * - `planHumanTyping()` is pure: given text + a speed it returns the
 *   full event stream (characters, backspaces, delays). Given the same
 *   random source it is deterministic, which is how the final text can
 *   be verified without waiting for real time to pass.
 * - `runHumanTyping()` plays that plan back in real time, and can be
 *   paused, resumed and cancelled.
 *
 * This only simulates typing speed/rhythm inside this app's own
 * editor. It does not claim the agent is a human, and it must never be
 * used to impersonate a person on any external site.
 */

import type { TypingSpeed } from "@/types/agent";
import {
  EFFECTIVE_CHARS_PER_SECOND,
  PER_FILE_OVERHEAD_SECONDS,
} from "@/lib/timeEstimates";

export type HumanTypingSpeed = TypingSpeed;

export interface HumanTypingPreset {
  /** Preset id — matches the existing TypingSpeed values. */
  id: TypingSpeed;
  label: string;
  /** Words per minute. A "word" is the usual 5 characters. */
  wpm: number;
  /** Probability (0–1) that a typeable letter is mistyped then fixed. */
  typoRate: number;
  /** Short description shown in the UI. */
  description: string;
}

export const HUMAN_TYPING_PRESETS: Record<TypingSpeed, HumanTypingPreset> = {
  slow: {
    id: "slow",
    label: "Slow",
    wpm: 25,
    typoRate: 0.02,
    description: "~25 WPM — careful, deliberate typing",
  },
  normal: {
    id: "normal",
    label: "Natural",
    wpm: 45,
    typoRate: 0.015,
    description: "~45 WPM — relaxed, natural typing",
  },
  fast: {
    id: "fast",
    label: "Fast",
    wpm: 65,
    typoRate: 0.01,
    description: "~65 WPM — quick, confident typing",
  },
};

/** Base milliseconds per keystroke for a WPM value (5 chars = 1 word). */
export function baseDelayMsForWpm(wpm: number): number {
  return Math.round(12000 / Math.max(10, wpm));
}

export type HumanTypingEvent =
  | { kind: "char"; char: string; delayMs: number }
  | { kind: "backspace"; delayMs: number };

export interface PlanHumanTypingOptions {
  /** Override the preset typo rate (0–1). Defaults to the preset rate. */
  typoRate?: number;
  /** Random source — inject a seeded one in tests for determinism. */
  random?: () => number;
}

const KEYBOARD_NEIGHBOURS: Record<string, string[]> = {
  a: ["s", "q", "z"],
  b: ["v", "n", "g"],
  c: ["x", "v", "d"],
  d: ["s", "f", "e", "c"],
  e: ["w", "r", "d"],
  f: ["d", "g", "r", "v"],
  g: ["f", "h", "t", "b"],
  h: ["g", "j", "y", "n"],
  i: ["u", "o", "k"],
  j: ["h", "k", "u", "m"],
  k: ["j", "l", "i"],
  l: ["k", "o", "p"],
  m: ["n", "j", "k"],
  n: ["b", "m", "h", "j"],
  o: ["i", "p", "l"],
  p: ["o", "l"],
  q: ["w", "a"],
  r: ["e", "t", "f"],
  s: ["a", "d", "w", "z"],
  t: ["r", "y", "g"],
  u: ["y", "i", "h"],
  v: ["c", "b", "f"],
  w: ["q", "e", "s"],
  x: ["z", "c", "s"],
  y: ["t", "u", "h"],
  z: ["a", "s", "x"],
};

/** Pick a plausible wrong key next to `char` on a QWERTY keyboard. */
export function pickTypoChar(char: string, random: () => number): string | null {
  const neighbours = KEYBOARD_NEIGHBOURS[char.toLowerCase()];
  if (!neighbours || neighbours.length === 0) return null;
  const picked = neighbours[Math.floor(random() * neighbours.length)];
  // Preserve the case of the intended character.
  return char === char.toUpperCase() ? picked.toUpperCase() : picked;
}

function isTypableLetter(char: string): boolean {
  return /^[a-zA-Z]$/.test(char);
}

/**
 * Delay before typing `char`, given the previous character.
 * Variable by design: jitter on every key, bursts, and longer pauses
 * at line breaks, punctuation and brackets.
 */
export function delayForChar(
  char: string,
  previousChar: string | null,
  preset: HumanTypingPreset,
  random: () => number,
  burstRemaining: number
): number {
  const base = baseDelayMsForWpm(preset.wpm);
  // In a burst the typist is "in flow": keys come noticeably faster.
  let ms = burstRemaining > 0 ? base * 0.45 : base * (0.65 + random() * 0.7);

  if (char === " ") ms += base * 0.25;
  if (char === "\n") ms += base * (0.9 + random() * 0.8);
  if (".,;:".includes(char)) ms += base * (0.5 + random() * 0.5);
  if ("{}()[]".includes(char)) ms += base * (0.6 + random() * 0.6);
  if (char === '"' || char === "'" || char === "`") ms += base * 0.3;
  // Starting a new line / statement after a pause: re-orienting.
  if (previousChar === "\n" && char !== " " && char !== "\n") {
    ms += base * (0.2 + random() * 0.3);
  }
  // Occasional longer "thinking" pause at a statement boundary.
  if ((char === "\n" || char === ";") && random() < 0.05) {
    ms += 300 + random() * 350;
  }
  return Math.round(ms);
}

/**
 * Build the full, planned event stream for typing `text`.
 * Playing the events in order and applying them to an empty string
 * always produces exactly `text` — typos are always corrected.
 */
export function planHumanTyping(
  text: string,
  speed: TypingSpeed,
  options: PlanHumanTypingOptions = {}
): HumanTypingEvent[] {
  const random = options.random ?? Math.random;
  const preset = HUMAN_TYPING_PRESETS[speed];
  const typoRate = options.typoRate ?? preset.typoRate;
  const events: HumanTypingEvent[] = [];

  let burstRemaining = 0;
  let previousChar: string | null = null;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    // Start a burst (3–6 fast keys) occasionally, on plain letters.
    if (burstRemaining <= 0 && isTypableLetter(char) && random() < 0.12) {
      burstRemaining = 3 + Math.floor(random() * 4);
    }

    const delayMs = delayForChar(char, previousChar, preset, random, burstRemaining);
    if (burstRemaining > 0) burstRemaining -= 1;

    // Rare realistic typo: wrong key, a beat, Backspace, correct key.
    // Only on letters, never on whitespace/punctuation/brackets, so
    // structure and indentation can never be corrupted.
    if (isTypableLetter(char) && random() < typoRate) {
      const wrong = pickTypoChar(char, random);
      if (wrong) {
        const base = baseDelayMsForWpm(preset.wpm);
        events.push({ kind: "char", char: wrong, delayMs });
        events.push({
          kind: "backspace",
          delayMs: Math.round(140 + random() * 180),
        });
        events.push({
          kind: "char",
          char,
          delayMs: Math.round(base * (0.7 + random() * 0.5)),
        });
        previousChar = char;
        continue;
      }
    }

    events.push({ kind: "char", char, delayMs });
    previousChar = char;
  }

  return events;
}

/** Apply one planned event to the text typed so far. */
export function applyHumanTypingEvent(
  currentText: string,
  event: HumanTypingEvent
): string {
  if (event.kind === "backspace") return currentText.slice(0, -1);
  return currentText + event.char;
}

/** Apply a whole plan and return the final text (must equal the input). */
export function applyHumanTypingPlan(events: HumanTypingEvent[]): string {
  return events.reduce(applyHumanTypingEvent, "");
}

export interface RunHumanTypingOptions extends PlanHumanTypingOptions {
  /** Called for every event, in order, as it happens. Optional. */
  onEvent?: (event: HumanTypingEvent, typedSoFar: string) => void;
  /** AbortSignal / controller: aborting stops typing immediately. */
  signal?: AbortSignal;
  /**
   * Pause gate: while this returns true, typing waits (checked every
   * 120 ms). The workspace wires this to its Pause control.
   */
  isPaused?: () => boolean;
  /** Sleep implementation — injectable so tests don't wait real time. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Play a human typing run in real time. Resolves with the final text
 * when the plan finishes, or with the partial text if aborted.
 * The final text is always a prefix of the intended text, and equals
 * it exactly when the run completes.
 */
export async function runHumanTyping(
  text: string,
  speed: TypingSpeed,
  options: RunHumanTypingOptions
): Promise<string> {
  const sleep = options.sleep ?? defaultSleep;
  const events = planHumanTyping(text, speed, {
    typoRate: options.typoRate,
    random: options.random,
  });
  let typed = "";

  for (const event of events) {
    if (options.signal?.aborted) break;
    // Wait out a pause without losing our place in the plan.
    while (options.isPaused?.()) {
      if (options.signal?.aborted) return typed;
      await sleep(120);
    }
    if (options.signal?.aborted) break;
    await sleep(Math.max(0, event.delayMs));
    if (options.signal?.aborted) break;
    typed = applyHumanTypingEvent(typed, event);
    options.onEvent?.(event, typed);
  }

  return typed;
}

/** Rough wall-clock estimate for a typing run, in milliseconds.
 *  Uses the calibrated effective rate from timeEstimates (plus the
 *  per-file overhead), so it agrees with the library estimates. */
export function estimateHumanTypingMs(text: string, speed: TypingSpeed): number {
  if (text.length === 0) return 0;
  return Math.round(
    (text.length / EFFECTIVE_CHARS_PER_SECOND[speed] +
      PER_FILE_OVERHEAD_SECONDS) *
      1000
  );
}
