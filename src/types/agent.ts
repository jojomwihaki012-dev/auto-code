export type SessionStatus =
  | "idle"
  | "working"
  | "break"
  | "paused"
  | "completed";

export type AgentMode = "demo" | "library" | "live";

export type TypingSpeed = "slow" | "normal" | "fast";

/** How much code a session types per task.
 * "short" — the original short recipe, for a quick look.
 * "long" (default) — the full expanded file: several hundred lines,
 * several thousand characters, typed key by key.
 * "full" — Long, plus the task's supporting files (types, data,
 * tests) typed after the primary file. */
export type CodingLength = "short" | "long" | "full";

/** Whether the human-typing indicators are shown in the code area.
 * "invisible" (default): the code still types key by key underneath,
 * but no "Human typing" pill, live WPM / current-key, or typing
 * keyboard steps are shown. "visible" restores all of them. */
export type TypingDisplay = "invisible" | "visible";

/** How keystrokes reach the editor. "monaco" (default) sends them
 *  through the editor itself — most reliable in this app.
 *  "synthetic" dispatches real DOM KeyboardEvents to the editor
 *  element (keydown / keypress / keyup, correct key/code/modifiers,
 *  but isTrusted: false — they cannot leave the page or type into
 *  other apps). "memory" records them in memory only, for tests or
 *  when no editor is mounted. "tauri" is only available in the
 *  desktop app: it forwards keystrokes to the Tauri shell, which
 *  types them OS-level with enigo into the focused window (still
 *  synthetic, not a trusted HID device — see src/lib/hidKeyboard.ts
 *  and desktop/README.md). There is deliberately no "hid" value:
 *  a web page cannot be a HID device. */
export type KeyboardDriverId = "monaco" | "synthetic" | "memory" | "tauri";

export interface SessionConfig {
  task: string;
  /** Total coding duration in minutes (min 90, max 600, default 120) */
  totalDurationMinutes: number;
  /** Work interval in minutes (default 60) */
  workIntervalMinutes: number;
  /** Rest interval in minutes (default 3; 2, 3, 5 or custom) */
  restIntervalMinutes: number;
  /** How much code to type per task (default "long" when absent). */
  codingLength?: CodingLength;
  /** Show only code while a session is coding (default true):
      no panels, headers, labels or status bar — just the code
      itself filling the screen. Esc exits back to the normal
      workspace; the session keeps typing. */
  codeOnlyMode?: boolean;
  /** Keep the coding activity alive while a session runs
      (default true): a heartbeat every 30s, the Screen Wake
      Lock, and a resume state so a reload / tab close / network
      drop picks up exactly where typing stopped. Turning it off
      stops the heartbeat and the wake lock; the auto-save and
      the resume state are still written, so nothing is lost. */
  keepAliveEnabled?: boolean;
  /** Anti-idle keyboard signal while a session runs (default
      true): once a minute the app presses F15 — a normally
      unbound key that types no character — so the keyboard does
      not register as idle during long coding runs. In the
      desktop app that is a real OS-level key event (enigo) and
      can reset an OS idle timer; in the browser it is synthetic
      DOM events only (isTrusted: false) and cannot. Runs only
      while the session is active and not paused by the user;
      breaks inside a session still signal. See antiIdle.ts. */
  antiIdleEnabled?: boolean;
  /** Deliberate human mistakes while typing (default true):
      occasionally the typist makes a realistic slip — a
      transposed or mistyped identifier, a duplicated word, a
      late closing bracket/semicolon — and then fixes it with
      real Backspace / retype events, the way a person does.
      The final file is always exactly the intended content;
      a mistake is never left in a saved file. See humanTyping.ts
      for the kinds, the frequency (about once every few dozen
      lines) and the save rollback that keeps a mid-mistake file
      off disk. Turning it off types clean. */
  humanErrorsEnabled?: boolean;
  /** How keystrokes reach the editor (default "monaco").
      See KeyboardDriverId: "synthetic" dispatches real DOM
      keyboard events (isTrusted: false); "memory" is in-memory
      only. Applies when a session starts. */
  keyboardDriver?: KeyboardDriverId;
}

export interface FileNode {
  id: string;
  name: string;
  path: string;
  type: "file" | "folder";
  language?: string;
  content?: string;
  children?: FileNode[];
  isOpen?: boolean;
  /**
   * Monotonically increasing content revision, bumped by
   * upsertFileInTree whenever a file's content changes (new files
   * start at 1; nodes without a rev — e.g. the INITIAL_FILES
   * template and states saved before revs existed — count as 0).
   * The workspace save guard (mergeFilesForSave in demoAgent.ts)
   * uses it to drop a stale file version instead of overwriting a
   * newer one. Renames preserve it (renameNode spreads the node).
   */
  rev?: number;
}

export interface AgentTask {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  filePath?: string;
}

export interface TerminalLine {
  id: string;
  text: string;
  type: "command" | "stdout" | "stderr" | "success" | "info";
  timestamp: string;
}

export interface ActivityEvent {
  id: string;
  message: string;
  detail?: string;
  type: "create" | "edit" | "command" | "test" | "system" | "keyboard";
  timestamp: string;
}

/**
 * Contract for connecting a real AI coding agent backend (e.g., WebSocket / SSE / REST)
 * in place of the built-in DemoAgent.
 */
export interface AgentAdapter {
  mode: AgentMode;
  start(task: string): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  readFile(path: string): Promise<string | null>;
  writeFile(path: string, content: string): Promise<void>;
  runCommand(command: string): Promise<{ exitCode: number; output: string }>;
}
