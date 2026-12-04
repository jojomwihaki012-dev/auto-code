/**
 * Coding activity keep-alive — long sessions must stay alive and
 * never die mid-typing.
 *
 * What kills a session today (and what this file covers):
 * - The screen / computer sleeping while a 45–50 minute Long file
 *   types → the Screen Wake Lock (held while a session is active).
 * - The tab being hidden / backgrounded: browsers throttle timers,
 *   so typing slows — the typing loop is driven by setTimeout, and
 *   the session timer is already timestamp-based, so both catch up
 *   instead of resetting; the heartbeat below re-syncs on return.
 * - A reload, tab close, or network drop mid-file → the typing
 *   resume state (this file) plus the server-side auto-save: the
 *   session can pick up exactly where it stopped.
 * - The work/rest timer firing mid-file → handled in the workspace
 *   page: a break pauses typing cleanly at the current event
 *   boundary (the plan and index are preserved) and resumes it
 *   automatically after the rest.
 *
 * Honest limits (also stated in the guide and README):
 * - This cannot keep a closed browser or a shut-down computer
 *   alive, and it cannot bypass trial / subscription expiry — the
 *   heartbeat checks access and stops the session when it ends.
 * - The Wake Lock only stops the *screen* sleeping; the OS can
 *   still sleep the machine, and a hidden tab can still be
 *   throttled by the browser. The resume state is the real safety
 *   net for those cases.
 */

import type { CodingLength, SessionStatus } from "@/types/agent";

/** Local key for the in-progress typing resume state. */
export const TYPING_RESUME_KEY = "codebona:typing-resume-v1";

/** How long a saved resume state stays valid (7 days). */
export const TYPING_RESUME_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Heartbeat interval while a session is active. */
export const KEEP_ALIVE_INTERVAL_MS = 30_000;

/** A heartbeat older than this is shown as stale. */
export const KEEP_ALIVE_STALE_MS = 60_000;

/**
 * Enough to resume a typing run after a reload / crash, without
 * storing the whole file in localStorage: the full file content is
 * regenerated from the library recipe (task + coding length) on
 * resume, and the saved file content must be a prefix of it —
 * otherwise the file is retyped from scratch.
 */
export interface TypingResumeState {
  version: 1;
  task: string;
  filePath: string;
  language: string;
  recipeId: string;
  stepId: string;
  /** Characters of the file already typed (and saved). */
  typedLength: number;
  codingLength: CodingLength;
  codeOnlyMode: boolean;
  totalDurationMinutes: number;
  workIntervalMinutes: number;
  restIntervalMinutes: number;
  sessionStatus: "working" | "paused";
  savedAt: number;
}

export function saveTypingResume(state: TypingResumeState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      TYPING_RESUME_KEY,
      JSON.stringify({ ...state, version: 1, savedAt: Date.now() })
    );
  } catch {
    // Storage unavailable: resume just won't survive a reload.
  }
}

export function loadTypingResume(): TypingResumeState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TYPING_RESUME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TypingResumeState>;
    if (
      parsed.version !== 1 ||
      typeof parsed.task !== "string" ||
      typeof parsed.filePath !== "string" ||
      typeof parsed.typedLength !== "number" ||
      typeof parsed.savedAt !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > TYPING_RESUME_TTL_MS) return null;
    return parsed as TypingResumeState;
  } catch {
    return null;
  }
}

export function clearTypingResume(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TYPING_RESUME_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** "Alive · 12s ago" label for the keep-alive status chip. */
export function formatAliveAge(lastHeartbeatAt: number | null, nowMs: number): string {
  if (lastHeartbeatAt === null) return "no heartbeat yet";
  const ageSec = Math.max(0, Math.floor((nowMs - lastHeartbeatAt) / 1000));
  if (ageSec < 5) return "just now";
  return `${ageSec}s ago`;
}

export type KeepAliveState = "off" | "alive" | "stale" | "reconnecting";

export interface KeepAlivePingResult {
  alive: boolean;
  lastActivityAt?: string;
  accessStatus?: string;
  /** Present when the server says access has ended. */
  accessEnded?: boolean;
}

/** One heartbeat ping. Cheap: a small JSON write, no file content. */
export async function sendKeepAlivePing(body: {
  status: SessionStatus;
  task?: string;
  filePath?: string;
}): Promise<KeepAlivePingResult> {
  const res = await fetch("/api/agent/keep-alive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`keep-alive ${res.status}`);
  const data = (await res.json()) as {
    alive?: boolean;
    lastActivityAt?: string;
    accessStatus?: string;
  };
  return {
    alive: data.alive === true,
    lastActivityAt: data.lastActivityAt,
    accessStatus: data.accessStatus,
    accessEnded: data.alive === false,
  };
}

/**
 * Screen Wake Lock manager. One owner per page (the workspace page
 * holds it while a session is active); re-acquires automatically
 * when the tab becomes visible again, because browsers release the
 * lock when a tab is hidden.
 */
export class WakeLockManager {
  private sentinel: WakeLockSentinel | null = null;
  private wanted = false;
  private onRelease: (() => void) | null = null;

  get supported(): boolean {
    return typeof navigator !== "undefined" && "wakeLock" in navigator;
  }

  get held(): boolean {
    return this.sentinel !== null;
  }

  async request(onRelease?: () => void): Promise<boolean> {
    this.wanted = true;
    if (onRelease) this.onRelease = onRelease;
    if (!this.supported) return false;
    try {
      this.sentinel = await navigator.wakeLock.request("screen");
      this.sentinel.addEventListener("release", () => {
        this.sentinel = null;
        this.onRelease?.();
        // The browser can release the lock on its own (tab hidden,
        // battery saver); if the session still wants it, ask again
        // when the tab is visible.
        if (this.wanted && document.visibilityState === "visible") {
          void this.request();
        }
      });
      return true;
    } catch {
      this.sentinel = null;
      return false;
    }
  }

  async release(): Promise<void> {
    this.wanted = false;
    if (!this.sentinel) return;
    const s = this.sentinel;
    this.sentinel = null;
    try {
      await s.release();
    } catch {
      // Already released.
    }
  }
}

/**
 * Last-resort fallback when the Wake Lock API is unavailable or the
 * browser denies it: a silent Web Audio loop (gain 0 — nothing is
 * ever heard). In some browsers an active audio context keeps the
 * page's timers from being throttled as aggressively while the tab
 * is hidden. Honestly, this is a weak fallback: it does not stop
 * the screen or the machine sleeping, and some browsers ignore it
 * entirely. The typing resume state is the real safety net — the
 * session can always pick up where it stopped.
 */
export class SilentAudioFallback {
  private ctx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;

  get active(): boolean {
    return this.ctx !== null;
  }

  start(): boolean {
    if (this.ctx) return true;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return false;
      const ctx = new Ctor();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.frequency.value = 440;
      osc.connect(gain);
      osc.start();
      void ctx.resume().catch(() => {});
      this.ctx = ctx;
      this.oscillator = osc;
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    try {
      this.oscillator?.stop();
    } catch {
      // Already stopped.
    }
    this.oscillator = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
