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
 * - Deliberate mistakes (see planHumanTyping): occasionally — about
 *   once every few dozen lines — the typist makes a realistic slip
 *   (a transposed or mistyped identifier, a duplicated word, a
 *   missing closing bracket/semicolon) and then fixes it, the way a
 *   person does: type the mistake, pause as if noticing, Backspace
 *   it away (or type the missing closer late), and carry on. The
 *   correction goes through the same real Backspace/typing events
 *   as the typo fix above, never a silent content swap — so the
 *   mistake is visible in the typing stream while it happens, and
 *   the final text is still byte-for-byte the intended code. A
 *   mistake cycle is tagged on its events (`mistake`), so the
 *   caller can tell the file is transiently wrong: saves made
 *   while a cycle is open must roll the file back to the correct
 *   prefix (`mistake.correctPrefixLength`), never persist the
 *   mistake — see the save path in src/app/workspace/page.tsx.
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
  | {
      kind: "char";
      char: string;
      delayMs: number;
      /** Set on events that belong to a deliberate mistake cycle. */
      mistake?: HumanTypingMistake;
    }
  | {
      kind: "backspace";
      delayMs: number;
      /** Set on events that belong to a deliberate mistake cycle. */
      mistake?: HumanTypingMistake;
    };

/**
 * A deliberate, realistic human mistake, made and then fixed
 * mid-typing — the way a person slips and corrects themselves.
 * See planHumanTyping for the frequency and the kinds.
 */
export type HumanMistakeKind =
  /** Two adjacent letters swapped inside an identifier
      ("function" typed as "fucntion"). */
  | "transposed-identifier"
  /** One letter replaced by a neighbouring QWERTY key inside an
      identifier ("count" typed as "counf"). */
  | "wrong-identifier"
  /** A line-final closer (`;`, `)`, `}`) typed late, after a
      "noticing" pause — the line visibly lacks it until then. */
  | "missing-closer"
  /** A word typed twice ("const const x"), then the duplicate
      deleted with Backspace. */
  | "duplicated-word";

export interface HumanTypingMistake {
  /** Per-plan sequence id ("m1", "m2", …) shared by every event
      of one mistake+fix cycle. */
  id: string;
  kind: HumanMistakeKind;
  /**
   * Length of the intended text typed correctly before this
   * mistake began — i.e. the index in the intended text where
   * the wrong content starts. While a cycle is open, the typed
   * text is the correct prefix of this length plus the mistake;
   * truncating the typed text to this length is always the last
   * correct state. Callers use it to roll a file back before
   * saving or recording a resume point mid-cycle.
   */
  correctPrefixLength: number;
}

/**
 * Chance (0–1) that an eligible typing site becomes a deliberate
 * mistake. Evaluated per eligible site (identifier start or
 * line-final closer), so a typical line offers a few chances;
 * with the minimum-lines-apart spacing below, a Long file gets
 * roughly one mistake every few dozen lines.
 */
export const HUMAN_MISTAKE_SITE_CHANCE = 0.02;

/** Lines that must pass after a mistake before another can start. */
export const HUMAN_MISTAKE_MIN_LINES_APART = 25;

/** Lines that must pass before the first mistake in a file, so a
 *  short file still gets one early enough to be seen. */
export const HUMAN_MISTAKE_FIRST_MIN_LINES = 3;

/** "Noticing" pause (ms) before a correction starts — the beat
 *  where the typist spots the slip. */
export const HUMAN_MISTAKE_NOTICE_DELAY_MS_MIN = 400;
export const HUMAN_MISTAKE_NOTICE_DELAY_MS_MAX = 900;

export interface PlanHumanTypingOptions {
  /** Override the preset typo rate (0–1). Defaults to the preset rate. */
  typoRate?: number;
  /**
   * Deliberate human mistakes (default true): occasionally make
   * a realistic slip and fix it. Set false to type clean — used
   * by the upload-retype path, which retypes the user's own
   * file and is not a coding session.
   */
  mistakes?: boolean;
  /** Override the per-site mistake chance (0–1). Defaults to
      HUMAN_MISTAKE_SITE_CHANCE. */
  mistakeRate?: number;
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

function isIdentifierChar(char: string): boolean {
  return /^[A-Za-z0-9_]$/.test(char);
}

/** The identifier starting at `start` in `text` ("" if none). */
function identifierAt(text: string, start: number): string {
  let j = start;
  while (j < text.length && isIdentifierChar(text[j])) j += 1;
  return text.slice(start, j);
}

/** Swap one adjacent interior pair of letters, e.g. "function"
 *  → "fucntion". Returns null when the swap would not change the
 *  identifier (repeated letters) or it is too short. */
function transposeIdentifier(
  identifier: string,
  random: () => number
): string | null {
  if (identifier.length < 4) return null;
  const k = 1 + Math.floor(random() * (identifier.length - 2));
  const chars = identifier.split("");
  const tmp = chars[k];
  chars[k] = chars[k + 1];
  chars[k + 1] = tmp;
  const wrong = chars.join("");
  return wrong === identifier ? null : wrong;
}

/** Replace one non-initial letter with a neighbouring QWERTY key,
 *  e.g. "count" → "counf". Returns null only if no neighbour
 *  exists (never for letters — every letter has neighbours). */
function wrongIdentifier(
  identifier: string,
  random: () => number
): string | null {
  const pos = 1 + Math.floor(random() * (identifier.length - 1));
  const wrong = pickTypoChar(identifier[pos], random);
  if (!wrong) return null;
  return (
    identifier.slice(0, pos) + wrong + identifier.slice(pos + 1)
  );
}

type MistakeSite =
  | { kind: "identifier"; identifier: string }
  | { kind: "closer"; char: string };

/**
 * The deliberate-mistake site at index `i`, if any. Two kinds of
 * site, both small and local:
 * - an identifier start (a letter following a non-identifier
 *   character) for an identifier of 4+ letters;
 * - a line-final closer (`;`, `)`, `}`) followed by a newline or
 *   the end of the text.
 * Nothing else is ever a mistake site: structure, indentation
 * and punctuation are never corrupted.
 */
function mistakeSiteAt(
  text: string,
  i: number,
  previousChar: string | null
): MistakeSite | null {
  const char = text[i];
  if (
    isTypableLetter(char) &&
    (previousChar === null || !isIdentifierChar(previousChar))
  ) {
    const identifier = identifierAt(text, i);
    if (identifier.length >= 4) return { kind: "identifier", identifier };
  }
  if (
    (char === ";" || char === ")" || char === "}") &&
    (i + 1 >= text.length || text[i + 1] === "\n")
  ) {
    return { kind: "closer", char };
  }
  return null;
}

/**
 * Plan one mistake+fix cycle for `site`, starting at index
 * `correctPrefixLength` in the intended text. Returns the events
 * to append to the plan, and whether the current character's
 * normal event was already emitted by the cycle (only the
 * missing-closer kind consumes it — the closer itself is the
 * cycle; every other kind leaves the normal loop to type the
 * correct text afterwards, so the final text stays exact).
 *
 * Every event of a cycle is tagged with the same `mistake`
 * object, so the caller can see the cycle open and close.
 * The correction always goes through real Backspace / typing
 * events — never a silent content swap.
 */
function planMistakeCycle(
  site: MistakeSite,
  correctPrefixLength: number,
  preset: HumanTypingPreset,
  random: () => number,
  sequence: number
): { events: HumanTypingEvent[]; consumedCurrentChar: boolean } | null {
  const base = baseDelayMsForWpm(preset.wpm);
  const noticeDelay = () =>
    Math.round(
      HUMAN_MISTAKE_NOTICE_DELAY_MS_MIN +
        random() *
          (HUMAN_MISTAKE_NOTICE_DELAY_MS_MAX -
            HUMAN_MISTAKE_NOTICE_DELAY_MS_MIN)
    );

  if (site.kind === "closer") {
    // The closer arrives late, after a "noticing" pause — during
    // the pause the line visibly lacks it. The typed text is a
    // correct prefix throughout, so no Backspace is needed and
    // nothing wrong can ever be saved.
    return {
      events: [
        {
          kind: "char",
          char: site.char,
          delayMs: noticeDelay() + Math.round(base * 0.5),
          mistake: {
            id: `m${sequence}`,
            kind: "missing-closer",
            correctPrefixLength,
          },
        },
      ],
      consumedCurrentChar: true,
    };
  }

  const identifier = site.identifier;
  const roll = random();
  let kind: HumanMistakeKind;
  let wrong: string | null = null;
  if (roll < 0.4) {
    kind = "transposed-identifier";
    wrong = transposeIdentifier(identifier, random);
    if (!wrong) {
      kind = "wrong-identifier";
      wrong = wrongIdentifier(identifier, random);
    }
  } else if (roll < 0.75) {
    kind = "wrong-identifier";
    wrong = wrongIdentifier(identifier, random);
  } else {
    kind = "duplicated-word";
  }

  const mistake: HumanTypingMistake = {
    id: `m${sequence}`,
    kind,
    correctPrefixLength,
  };

  if (kind === "duplicated-word") {
    // Type the word and its following space twice, notice, delete
    // the duplicate with Backspace. The normal loop then types the
    // word once, correctly, afterwards.
    const extra = `${identifier} `;
    const events: HumanTypingEvent[] = [];
    for (const ch of extra) {
      events.push({
        kind: "char",
        char: ch,
        delayMs: Math.round(base * (0.65 + random() * 0.7)),
        mistake,
      });
    }
    for (let n = 0; n < extra.length; n += 1) {
      events.push({
        kind: "backspace",
        delayMs:
          n === 0 ? noticeDelay() : Math.round(60 + random() * 60),
        mistake,
      });
    }
    return { events, consumedCurrentChar: false };
  }

  if (!wrong) return null;
  const events: HumanTypingEvent[] = [];
  for (const ch of wrong) {
    events.push({
      kind: "char",
      char: ch,
      delayMs: Math.round(base * (0.65 + random() * 0.7)),
      mistake,
    });
  }
  for (let n = 0; n < wrong.length; n += 1) {
    events.push({
      kind: "backspace",
      delayMs: n === 0 ? noticeDelay() : Math.round(60 + random() * 60),
      mistake,
    });
  }
  return { events, consumedCurrentChar: false };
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
 * always produces exactly `text` — typos and deliberate mistakes
 * are always corrected before the plan ends. A mistake cycle is
 * tagged on its events (`mistake`): while one is open, the typed
 * text holds the wrong content — the caller must not persist it
 * (roll back to `mistake.correctPrefixLength` first).
 *
 * Frequency: about once every few dozen lines (see
 * HUMAN_MISTAKE_SITE_CHANCE / HUMAN_MISTAKE_MIN_LINES_APART).
 * The mistake is small and local by construction — a slipped
 * identifier, a duplicated word, a late closer — and the
 * correction is real Backspace / retype events, so the slip is
 * visible in the typing stream exactly as a human's would be.
 */
export function planHumanTyping(
  text: string,
  speed: TypingSpeed,
  options: PlanHumanTypingOptions = {}
): HumanTypingEvent[] {
  const random = options.random ?? Math.random;
  const preset = HUMAN_TYPING_PRESETS[speed];
  const typoRate = options.typoRate ?? preset.typoRate;
  const mistakesEnabled = options.mistakes ?? true;
  const mistakeRate = options.mistakeRate ?? HUMAN_MISTAKE_SITE_CHANCE;
  const events: HumanTypingEvent[] = [];

  let burstRemaining = 0;
  let previousChar: string | null = null;
  let linesSinceMistake = 0;
  let mistakesSoFar = 0;
  let mistakeSequence = 0;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    // Start a burst (3–6 fast keys) occasionally, on plain letters.
    if (burstRemaining <= 0 && isTypableLetter(char) && random() < 0.12) {
      burstRemaining = 3 + Math.floor(random() * 4);
    }

    const delayMs = delayForChar(char, previousChar, preset, random, burstRemaining);
    if (burstRemaining > 0) burstRemaining -= 1;
    if (char === "\n") linesSinceMistake += 1;

    // Deliberate human mistake: occasionally the typist slips
    // and then fixes it, like a person. Spaced out — at least
    // HUMAN_MISTAKE_MIN_LINES_APART lines between mistakes (fewer
    // before the first, so a short file still gets one) — and
    // only at the sites mistakeSiteAt allows, so the slip is
    // always small and local. The cycle's events are tagged, and
    // the correct text is still typed afterwards by the normal
    // path below (unless the cycle consumed the character, as a
    // missing closer does).
    let consumedByMistake = false;
    if (mistakesEnabled) {
      const site = mistakeSiteAt(text, i, previousChar);
      const minLinesApart =
        mistakesSoFar === 0
          ? HUMAN_MISTAKE_FIRST_MIN_LINES
          : HUMAN_MISTAKE_MIN_LINES_APART;
      if (
        site &&
        linesSinceMistake >= minLinesApart &&
        random() < mistakeRate
      ) {
        const planned = planMistakeCycle(
          site,
          i,
          preset,
          random,
          mistakeSequence + 1
        );
        if (planned) {
          mistakeSequence += 1;
          events.push(...planned.events);
          linesSinceMistake = 0;
          mistakesSoFar += 1;
          consumedByMistake = planned.consumedCurrentChar;
        }
      }
    }

    if (!consumedByMistake) {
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
    }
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

/**
 * The mistake+fix cycles in a plan, in order — one entry per cycle
 * with its kind. Used by tests and the smoke test to confirm a
 * plan actually contains a slip (and which kind) without waiting
 * for real-time typing.
 */
export function listMistakeCycles(
  events: HumanTypingEvent[]
): HumanTypingMistake[] {
  const seen = new Map<string, HumanTypingMistake>();
  for (const event of events) {
    if (event.mistake && !seen.has(event.mistake.id)) {
      seen.set(event.mistake.id, event.mistake);
    }
  }
  return [...seen.values()];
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
 * The final text equals the intended text exactly when the run
 * completes. While a deliberate mistake cycle is open the typed
 * text transiently holds the wrong token (it is corrected before
 * the plan ends); outside a cycle it is always a prefix of the
 * intended text.
 */
export async function runHumanTyping(
  text: string,
  speed: TypingSpeed,
  options: RunHumanTypingOptions
): Promise<string> {
  const sleep = options.sleep ?? defaultSleep;
  const events = planHumanTyping(text, speed, {
    typoRate: options.typoRate,
    mistakes: options.mistakes,
    mistakeRate: options.mistakeRate,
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
