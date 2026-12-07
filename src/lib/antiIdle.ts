/**
 * Anti-idle keyboard signal — while a coding session is active,
 * periodically emit a harmless keyboard signal so the keyboard /
 * machine does not register as idle and the session is not
 * interrupted by idle timers, screen lock, or sleep during long
 * coding runs. This sits next to the keep-alive system
 * (src/lib/keepAlive.ts): the heartbeat + wake lock keep the
 * *session* alive, this keeps the *keyboard* from looking idle.
 *
 * Honest limits — read before assuming this resets OS idle timers:
 *
 * DESKTOP (real): inside the Tauri desktop app, the pulse goes
 * through the existing Tauri enigo bridge (`desktop_press_key`,
 * key "F15") and posts a real OS-level key event. That is the
 * only path that can reset an OS idle timer. It is still
 * synthetic input, not a trusted HID device (see hidKeyboard.ts),
 * and it goes to whatever window is focused — which, in the
 * desktop app, is the CodeBona window itself. F15 is chosen
 * because it is normally unbound: it types no character, moves
 * no caret, triggers no shortcut, and steals no focus.
 *
 * BROWSER (best effort, honestly labelled): a web page cannot
 * send an OS-level key event — synthetic DOM KeyboardEvents have
 * `isTrusted: false` and do not reset OS idle timers. The
 * browser pulse therefore dispatches F15 keydown/keyup DOM
 * events to the editor element through the session's keyboard
 * driver (the same driver abstraction the typing engine uses).
 * They are observable by any DOM listener in the page, which is
 * what an in-page idle detector sees — but they do NOT stop the
 * screen locking or the machine sleeping. The UI says so.
 *
 * Behaviour, by design:
 * - Runs ONLY while a coding session is active AND not paused
 *   by the user (status "working" or "break" — a work/rest break
 *   is still a running session, so the signal continues through
 *   it). A user pause stops the signal: pausing is the user
 *   deliberately stopping work.
 * - One pulse immediately when the signal starts, then one every
 *   ANTI_IDLE_INTERVAL_MS. The interval (60 s) is far below
 *   typical idle timeouts (usually 5–15 minutes) while staying
 *   cheap: one key event a minute.
 * - Never types characters, never moves the caret, never
 *   interferes with real typing: F15 produces no character in
 *   any app, and the pulse is a single press+release.
 * - The pulse can never interleave characters with the typing
 *   engine, including a deliberate-mistake correction (see
 *   humanTyping.ts): F15 types no character and moves no caret,
 *   and the pulse goes through the driver outside the typing
 *   plan — it cannot insert or delete text, so a pulse firing
 *   mid-correction is harmless by construction.
 * - The session's own typing already produces key events while
 *   it types; the pulse exists for the gaps — long files with
 *   slow speeds, work/rest breaks, and the pauses between files.
 */

import type { KeyboardDriver } from "./keyboardAutomation";
import { isTauriApp, tauriPressKey } from "./tauriBridge";

/** The harmless key the pulse presses. F15: normally unbound, no
 *  character, no caret movement, no shortcut. enigo 0.6 maps it
 *  on Linux (X11 keysym F15), Windows (VK_F15) and macOS
 *  (KeyCode::F15); the Rust side maps the name "F15" in
 *  src-tauri/src/keyboard.rs. */
export const ANTI_IDLE_KEY = "F15" as const;

/**
 * How often the pulse fires. 60 s: far below typical idle
 * timeouts (5–15 min for screen lock / sleep timers), so the
 * keyboard never looks idle during a session, while staying
 * cheap — one key event per minute, and the keep-alive
 * heartbeat already fires every 30 s for the session itself.
 */
export const ANTI_IDLE_INTERVAL_MS = 60_000;

/** Which path a pulse took. "desktop" is the only path that can
 *  reset an OS idle timer; "browser" is DOM events only. */
export type AntiIdlePath = "desktop" | "browser";

export interface AntiIdlePulseInfo {
  /** Pulses emitted since the manager was started (1-based). */
  count: number;
  /** Epoch ms the pulse was emitted. */
  at: number;
  /** Which path it took. */
  path: AntiIdlePath;
}

export interface AntiIdleManagerOptions {
  /** Resolved fresh on every pulse, so a driver change or editor
   *  remount mid-session is picked up without restarting. */
  getDriver: () => KeyboardDriver | null;
  /** Called after every pulse (including the first, immediate
   *  one), so the UI can show the count / last-pulse time. */
  onPulse?: (info: AntiIdlePulseInfo) => void;
  /** Override for tests only — the page always uses the default. */
  intervalMs?: number;
}

/**
 * Owns the anti-idle interval for one session. Start it when a
 * session starts (or resumes from a user pause), stop it when the
 * session is paused by the user, stops, or completes. Starting
 * twice is a no-op; stopping twice is a no-op; a pulse that
 * throws (a driver failing, the Tauri command missing) is
 * swallowed and counted as failed, never breaking the session.
 */
export class AntiIdleManager {
  private timer: ReturnType<typeof setInterval> | null = null;
  private count = 0;
  private lastPulseAt: number | null = null;
  private lastPath: AntiIdlePath | null = null;
  private readonly intervalMs: number;

  constructor(private readonly options: AntiIdleManagerOptions) {
    this.intervalMs = options.intervalMs ?? ANTI_IDLE_INTERVAL_MS;
  }

  get active(): boolean {
    return this.timer !== null;
  }

  get pulseCount(): number {
    return this.count;
  }

  get lastPulse(): AntiIdlePulseInfo | null {
    if (this.lastPulseAt === null || this.lastPath === null) return null;
    return { count: this.count, at: this.lastPulseAt, path: this.lastPath };
  }

  start(): void {
    if (this.timer !== null) return;
    // First pulse immediately: the session is signalled from the
    // very start, and the UI / tests can observe a pulse without
    // waiting a full interval.
    this.emit();
    this.timer = setInterval(() => this.emit(), this.intervalMs);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emit(): void {
    try {
      let path: AntiIdlePath;
      if (isTauriApp()) {
        // Desktop: real OS-level F15 via enigo, regardless of
        // which keyboard driver the session uses for typing —
        // the Tauri path is the only one that can reset an OS
        // idle timer, so it is preferred whenever it exists.
        tauriPressKey(ANTI_IDLE_KEY);
        path = "desktop";
      } else {
        // Browser: through the session's keyboard driver, which
        // dispatches F15 DOM events to the editor element.
        // Synthetic events (isTrusted: false) — they do NOT
        // reset OS idle timers; the UI says so.
        this.options.getDriver()?.pressKey(ANTI_IDLE_KEY);
        path = "browser";
      }
      this.count += 1;
      this.lastPulseAt = Date.now();
      this.lastPath = path;
      this.options.onPulse?.({
        count: this.count,
        at: this.lastPulseAt,
        path,
      });
    } catch {
      // A failed pulse must never break the session: the
      // typing loop, the heartbeat and the autosave all carry
      // on, and the next interval tries again.
    }
  }
}
