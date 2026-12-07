/**
 * Keyboard automation — express agent edits as the keyboard actions a
 * user would make, instead of silently replacing file contents.
 *
 * An edit becomes a script of actions:
 *   type text (character by character, via the human typer),
 *   Enter, Tab, Backspace / Delete, arrow-key navigation,
 *   Ctrl+S (save), Ctrl+Z (undo), Ctrl+F (find).
 *
 * Those actions are executed through a `KeyboardDriver`. In the web
 * IDE the driver focuses the real Monaco editor, moves its cursor so
 * the caret visibly follows the typing, attempts the keystroke through
 * Monaco (`editor.trigger`), and reports the resulting text change —
 * Monaco in this app is a controlled, read-only view, so the file
 * state itself is updated by the caller from the driver's events.
 * In VS Code the same action names are sent over the bridge and the
 * extension performs real editor edits (see vscode-extension/).
 *
 * Three drivers exist; the workspace settings pick one (persisted,
 * default "monaco"):
 *   - "monaco" — `MonacoKeyboardDriver`: keystrokes via
 *     `editor.trigger`, the most reliable in this app.
 *   - "synthetic" — `SyntheticKeyboardDriver`: dispatches real
 *     `KeyboardEvent`s (keydown / keypress / keyup, in that order,
 *     with correct key/code/keyCode/which and modifiers) to the
 *     focused editor element. They are observable by any DOM
 *     listener, which is what an automation that must "press keys"
 *     needs — but they are synthetic, so `event.isTrusted` is
 *     `false`, Monaco does not insert text from them, and they
 *     cannot type into other apps. The file state is still updated
 *     by the caller from the typing events, exactly as with the
 *     Monaco driver.
 *   - "memory" — `InMemoryKeyboardDriver`: no editor, used when
 *     none is mounted (and in tests).
 * A real OS-level HID device is a different thing entirely and is
 * NOT available from a web page; see `src/lib/hidKeyboard.ts` for
 * the honestly-scoped desktop design.
 *
 * Every action is logged (label + key) so the workspace can show the
 * keyboard steps in the activity feed, next to the agent steps.
 *
 * Scope note: this automates typing inside this app's own editor
 * only. It is not a system-wide macro tool and must not be used to
 * drive other applications or impersonate a person elsewhere.
 */

import type { KeyboardDriverId, TypingSpeed } from "@/types/agent";
import {
  HUMAN_TYPING_PRESETS,
  planHumanTyping,
  type HumanTypingEvent,
} from "./humanTyping";

export type KeyboardKey =
  | "Enter"
  | "Tab"
  | "Backspace"
  | "Delete"
  | "ArrowLeft"
  | "ArrowRight"
  | "ArrowUp"
  | "ArrowDown"
  | "Escape"
  | "Space"
  /** F15 — the anti-idle pulse key (see antiIdle.ts). Normally
   *  unbound: it types no character and moves no caret. The
   *  Monaco driver dispatches it as DOM events on the editor's
   *  input area (like save() does for Ctrl+S); the synthetic
   *  driver dispatches it to its target; the Tauri driver sends
   *  it OS-level via enigo. */
  | "F15";

export type KeyboardAction =
  | { kind: "type"; text: string }
  | { kind: "key"; key: KeyboardKey }
  | { kind: "save" }
  | { kind: "undo" }
  | { kind: "find" }
  | { kind: "goto"; line: number; column: number };

export interface KeyboardStep {
  id: string;
  /** Human-readable label, e.g. `Type "fun"`, `Enter`, `Ctrl+S`. */
  label: string;
  /** The key involved, when the step is a single key. */
  key?: string;
  timestamp: string;
}

export function describeKeyboardAction(action: KeyboardAction): string {
  switch (action.kind) {
    case "type":
      return action.text === "\n"
        ? "Enter"
        : action.text === "\t"
          ? "Tab"
          : `Type "${action.text.length > 24 ? `${action.text.slice(0, 24)}…` : action.text}"`;
    case "key":
      return action.key;
    case "save":
      return "Ctrl+S — Save";
    case "undo":
      return "Ctrl+Z — Undo";
    case "find":
      return "Ctrl+F — Find";
    case "goto":
      return `Go to Ln ${action.line}, Col ${action.column}`;
  }
}

/**
 * Turn a block of text into user-like keyboard actions: Enter for a
 * newline, and the remaining characters as typed text. Indentation
 * stays as spaces (typed out), never silently converted to tabs, so
 * the final text is unchanged.
 */
export function buildKeyboardScriptForText(text: string): KeyboardAction[] {
  const actions: KeyboardAction[] = [];
  let buffer = "";
  const flush = () => {
    if (buffer) {
      actions.push({ kind: "type", text: buffer });
      buffer = "";
    }
  };
  for (const char of text) {
    if (char === "\n") {
      flush();
      actions.push({ kind: "key", key: "Enter" });
    } else {
      buffer += char;
    }
  }
  flush();
  return actions;
}

/** A script that types text, then saves — the way a user finishes a file. */
export function buildTypeAndSaveScript(text: string): KeyboardAction[] {
  return [...buildKeyboardScriptForText(text), { kind: "save" }];
}

export interface KeyboardDriver {
  /** Focus the editor so the caret is visible while typing. */
  focus(): void;
  /** Move the visible caret (1-based line / column). */
  moveCursor(line: number, column: number): void;
  /** Type one character at the caret, if the editor accepts it. */
  typeChar(char: string): void;
  /** Delete the character before the caret, if the editor accepts it. */
  backspace(): void;
  /** Press a named key (Enter, Tab, arrows, …). */
  pressKey(key: KeyboardKey): void;
  /** Save the current file. */
  save(): void;
  /** Undo the last edit. */
  undo(): void;
  /** Open find (Ctrl+F). Optional: drivers without a real find just skip it. */
  find?(): void;
}

/** The drivers the workspace settings can pick. "hid" is deliberately
 *  not one of them: a web page cannot be a HID device (see hidKeyboard.ts),
 *  so it is shown as unavailable in the settings instead of selectable.
 *  "tauri" is only selectable inside the desktop app — the settings
 *  modal hides it in the browser. */
export const KEYBOARD_DRIVERS: {
  id: KeyboardDriverId;
  label: string;
  desc: string;
}[] = [
  {
    id: "monaco",
    label: "Monaco (default)",
    desc: "Keystrokes through the editor — most reliable in this app.",
  },
  {
    id: "synthetic",
    label: "Synthetic events",
    desc: "Real DOM keydown / keypress / keyup events on the editor element (isTrusted: false).",
  },
  {
    id: "memory",
    label: "In-memory",
    desc: "No editor — keystrokes are recorded in memory only (tests / no editor mounted).",
  },
  {
    id: "tauri",
    label: "Desktop (Tauri)",
    desc: "OS-level typing via the desktop shell (enigo) into the focused window — desktop app only.",
  },
];

export function isKeyboardDriverId(value: unknown): value is KeyboardDriverId {
  return (
    value === "monaco" ||
    value === "synthetic" ||
    value === "memory" ||
    value === "tauri"
  );
}

export interface MonacoLikeEditor {
  focus?: () => void;
  setPosition?: (position: { lineNumber: number; column: number }) => void;
  revealPositionInCenterIfOutsideViewport?: (position: {
    lineNumber: number;
    column: number;
  }) => void;
  trigger?: (
    source: string,
    handlerId: string,
    payload?: unknown
  ) => void;
  /** The editor's root DOM node, for dispatching real key events. */
  getDomNode?: () => HTMLElement | null;
}

/**
 * Driver for a Monaco editor instance. Keystrokes are attempted
 * through `editor.trigger("keyboard", "type", …)` and navigation
 * through `setPosition`, both best-effort: the web IDE keeps Monaco
 * read-only and controlled, so a trigger that the editor refuses
 * simply does nothing — the file state is still updated by the
 * caller from the typing events, and the caret still visibly moves.
 */
export class MonacoKeyboardDriver implements KeyboardDriver {
  constructor(private editor: MonacoLikeEditor | null) {}

  focus(): void {
    try {
      this.editor?.focus?.();
    } catch {
      // Editor not mounted yet — typing still proceeds via state.
    }
  }

  moveCursor(line: number, column: number): void {
    try {
      const position = { lineNumber: Math.max(1, line), column: Math.max(1, column) };
      this.editor?.setPosition?.(position);
      this.editor?.revealPositionInCenterIfOutsideViewport?.(position);
    } catch {
      // Ignore — cursor mirroring is cosmetic.
    }
  }

  typeChar(char: string): void {
    try {
      if (char === "\n") {
        this.pressKey("Enter");
        return;
      }
      this.editor?.trigger?.("keyboard", "type", { text: char });
    } catch {
      // Read-only editor refuses the keystroke; state still updates.
    }
  }

  backspace(): void {
    try {
      this.editor?.trigger?.("keyboard", "deleteLeft", {});
    } catch {
      // Ignore — see typeChar.
    }
  }

  pressKey(key: KeyboardKey): void {
    try {
      if (key === "Enter") {
        this.editor?.trigger?.("keyboard", "type", { text: "\n" });
      } else if (key === "Tab") {
        this.editor?.trigger?.("keyboard", "tab", {});
      } else if (key === "Backspace") {
        this.backspace();
      } else if (key === "Delete") {
        this.editor?.trigger?.("keyboard", "deleteRight", {});
      } else if (key === "F15") {
        // Anti-idle pulse (see antiIdle.ts): Monaco has no F15
        // command, so dispatch real DOM keydown/keyup events on
        // the editor's input area — the same target save() uses
        // for Ctrl+S. F15 produces no character and Monaco
        // inserts nothing from it; the events are only
        // observable by DOM listeners in the page, which is
        // exactly what the browser anti-idle path can offer.
        // They do NOT reset OS idle timers (isTrusted: false).
        const target = this.editor
          ?.getDomNode?.()
          ?.querySelector("textarea.inputarea") as HTMLElement | null;
        if (target) {
          pressKeyOnTarget(target, keySpecForNamedKey("F15"));
        }
      }
      // Arrow keys / Escape / Space need no Monaco trigger here —
      // the caret is moved explicitly with moveCursor().
    } catch {
      // Ignore — see typeChar.
    }
  }

  save(): void {
    try {
      // Standalone Monaco has no "editor.action.save" command — the
      // old editor.trigger() call for it only logged a console
      // error ("command 'editor.action.save' not found"). Dispatch
      // a real Ctrl+S key event to the editor's input area instead,
      // the way a user presses it. The real save is the workspace
      // auto-save (see saveWorkspaceNow in the workspace page).
      const target = this.editor
        ?.getDomNode?.()
        ?.querySelector("textarea.inputarea") as HTMLElement | null;
      if (target) {
        pressKeyOnTarget(target, keySpecForCtrl("s"), { ctrlKey: true });
      }
    } catch {
      // Ignore — the workspace autosaves the file state separately.
    }
  }

  undo(): void {
    try {
      this.editor?.trigger?.("keyboard", "undo", {});
    } catch {
      // Ignore.
    }
  }

  find(): void {
    try {
      this.editor?.trigger?.("keyboard", "actions.find", {});
    } catch {
      // Ignore — find is best-effort in the read-only editor.
    }
  }
}

/**
 * Driver that dispatches real DOM `KeyboardEvent`s to the focused
 * editor element — keydown, then keypress (only for keys that
 * produce a character: printable characters and Enter), then keyup —
 * in the same human-timing order the typer produces them, with
 * correct `key`, `code`, `keyCode`/`which`, `bubbles`, `cancelable`
 * and modifier flags (Ctrl+S / Ctrl+Z / Ctrl+F carry `ctrlKey`).
 *
 * Honest limits, stated plainly:
 * - The events are synthetic: the browser sets `isTrusted` to
 *   `false` and no web code can change that. Anything checking
 *   `isTrusted` (the browser itself, some extensions) can tell
 *   they did not come from a physical keyboard.
 * - Monaco does not insert text from bare keydown/keypress events
 *   (it listens to `input` / composition on its textarea), so —
 *   exactly like the Monaco driver — the file state is updated by
 *   the caller from the typing events, not by the editor consuming
 *   these events. What this driver adds is observability: any DOM
 *   listener on the editor element (or the document) sees real key
 *   events, in order, with the right keys — which is what keyboard
 *   automation that must "press keys" needs.
 * - It cannot type into other apps, other tabs, or the OS. For
 *   that, a trusted OS-level device is needed; see hidKeyboard.ts.
 */
interface KeySpec {
  key: string;
  code: string;
  keyCode: number;
  /** Shift held for this key (upper-case letters, shifted punctuation). */
  shiftKey: boolean;
  /** Whether a keypress event follows the keydown (character keys). */
  producesChar: boolean;
}

const SHIFTED_PUNCTUATION: Record<string, { code: string; keyCode: number }> = {
  "!": { code: "Digit1", keyCode: 49 },
  "@": { code: "Digit2", keyCode: 50 },
  "#": { code: "Digit3", keyCode: 51 },
  $: { code: "Digit4", keyCode: 52 },
  "%": { code: "Digit5", keyCode: 53 },
  "^": { code: "Digit6", keyCode: 54 },
  "&": { code: "Digit7", keyCode: 55 },
  "*": { code: "Digit8", keyCode: 56 },
  "(": { code: "Digit9", keyCode: 57 },
  ")": { code: "Digit0", keyCode: 48 },
  _: { code: "Minus", keyCode: 189 },
  "+": { code: "Equal", keyCode: 187 },
  "{": { code: "BracketLeft", keyCode: 219 },
  "}": { code: "BracketRight", keyCode: 221 },
  ":": { code: "Semicolon", keyCode: 186 },
  '"': { code: "Quote", keyCode: 222 },
  "~": { code: "Backquote", keyCode: 192 },
  "|": { code: "Backslash", keyCode: 220 },
  "<": { code: "Comma", keyCode: 188 },
  ">": { code: "Period", keyCode: 190 },
  "?": { code: "Slash", keyCode: 191 },
};

const PLAIN_PUNCTUATION: Record<string, { code: string; keyCode: number }> = {
  "-": { code: "Minus", keyCode: 189 },
  "=": { code: "Equal", keyCode: 187 },
  "[": { code: "BracketLeft", keyCode: 219 },
  "]": { code: "BracketRight", keyCode: 221 },
  ";": { code: "Semicolon", keyCode: 186 },
  "'": { code: "Quote", keyCode: 222 },
  "`": { code: "Backquote", keyCode: 192 },
  "\\": { code: "Backslash", keyCode: 220 },
  ",": { code: "Comma", keyCode: 188 },
  ".": { code: "Period", keyCode: 190 },
  "/": { code: "Slash", keyCode: 191 },
};

/** Physical-code spec for one printable character (US layout). */
export function keySpecForChar(char: string): KeySpec {
  if (char === " ") {
    return { key: " ", code: "Space", keyCode: 32, shiftKey: false, producesChar: true };
  }
  if (char >= "a" && char <= "z") {
    return { key: char, code: `Key${char.toUpperCase()}`, keyCode: char.charCodeAt(0) - 32, shiftKey: false, producesChar: true };
  }
  if (char >= "A" && char <= "Z") {
    return { key: char, code: `Key${char}`, keyCode: char.charCodeAt(0), shiftKey: true, producesChar: true };
  }
  if (char >= "0" && char <= "9") {
    return { key: char, code: `Digit${char}`, keyCode: char.charCodeAt(0), shiftKey: false, producesChar: true };
  }
  const shifted = SHIFTED_PUNCTUATION[char];
  if (shifted) {
    return { key: char, code: shifted.code, keyCode: shifted.keyCode, shiftKey: true, producesChar: true };
  }
  const plain = PLAIN_PUNCTUATION[char];
  if (plain) {
    return { key: char, code: plain.code, keyCode: plain.keyCode, shiftKey: false, producesChar: true };
  }
  // Anything else (non-ASCII, emoji, …): no known physical code.
  // The key is still exact; code is left empty rather than guessed.
  return { key: char, code: "", keyCode: char.codePointAt(0) ?? 0, shiftKey: false, producesChar: true };
}

/** Spec for a named (non-printable) key. */
export function keySpecForNamedKey(key: KeyboardKey): KeySpec {
  switch (key) {
    case "Enter":
      return { key: "Enter", code: "Enter", keyCode: 13, shiftKey: false, producesChar: true };
    case "Tab":
      return { key: "Tab", code: "Tab", keyCode: 9, shiftKey: false, producesChar: false };
    case "Backspace":
      return { key: "Backspace", code: "Backspace", keyCode: 8, shiftKey: false, producesChar: false };
    case "Delete":
      return { key: "Delete", code: "Delete", keyCode: 46, shiftKey: false, producesChar: false };
    case "ArrowLeft":
      return { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37, shiftKey: false, producesChar: false };
    case "ArrowUp":
      return { key: "ArrowUp", code: "ArrowUp", keyCode: 38, shiftKey: false, producesChar: false };
    case "ArrowRight":
      return { key: "ArrowRight", code: "ArrowRight", keyCode: 39, shiftKey: false, producesChar: false };
    case "ArrowDown":
      return { key: "ArrowDown", code: "ArrowDown", keyCode: 40, shiftKey: false, producesChar: false };
    case "Escape":
      return { key: "Escape", code: "Escape", keyCode: 27, shiftKey: false, producesChar: false };
    case "F15":
      // Anti-idle pulse key: keyCode 126 (the standard DOM value
      // for F15), produces no character, so only keydown + keyup
      // are dispatched — nothing is ever inserted.
      return { key: "F15", code: "F15", keyCode: 126, shiftKey: false, producesChar: false };
    case "Space":
      return { key: " ", code: "Space", keyCode: 32, shiftKey: false, producesChar: true };
  }
}

/** Spec for a Ctrl+letter shortcut (Ctrl+S / Ctrl+Z / Ctrl+F). */
export function keySpecForCtrl(letter: "s" | "z" | "f"): KeySpec {
  const upper = letter.toUpperCase();
  return {
    key: letter,
    code: `Key${upper}`,
    keyCode: upper.charCodeAt(0),
    shiftKey: false,
    producesChar: false,
  };
}

function dispatchKeyEvent(
  target: EventTarget,
  type: "keydown" | "keypress" | "keyup",
  spec: KeySpec,
  modifiers: { ctrlKey?: boolean } = {}
): void {
  target.dispatchEvent(
    new KeyboardEvent(type, {
      key: spec.key,
      code: spec.code,
      keyCode: spec.keyCode,
      which: spec.keyCode,
      bubbles: true,
      cancelable: true,
      composed: true,
      ctrlKey: modifiers.ctrlKey ?? false,
      shiftKey: spec.shiftKey,
      altKey: false,
      metaKey: false,
      repeat: false,
      location: 0,
    })
  );
}

/** One full key press: keydown, keypress when the key produces a
 *  character, then keyup — the order a physical keyboard produces. */
function pressKeyOnTarget(
  target: EventTarget,
  spec: KeySpec,
  modifiers: { ctrlKey?: boolean } = {}
): void {
  dispatchKeyEvent(target, "keydown", spec, modifiers);
  if (spec.producesChar) {
    dispatchKeyEvent(target, "keypress", spec, modifiers);
  }
  dispatchKeyEvent(target, "keyup", spec, modifiers);
}

export class SyntheticKeyboardDriver implements KeyboardDriver {
  constructor(
    private editor: MonacoLikeEditor | null,
    private resolveTarget?: () => HTMLElement | null
  ) {}

  /** The element the events go to: an explicit target when given,
   *  otherwise Monaco's own input textarea (the element a physical
   *  keyboard would type into), otherwise the focused element,
   *  otherwise the document body. Resolved on every dispatch, so a
   *  remounted editor is picked up without rebuilding the driver. */
  private target(): EventTarget | null {
    if (typeof document === "undefined") return null;
    try {
      const custom = this.resolveTarget?.();
      if (custom) return custom;
      const monacoInput = document.querySelector(
        ".monaco-editor textarea.inputarea"
      );
      if (monacoInput) return monacoInput;
      if (document.activeElement instanceof HTMLElement) {
        return document.activeElement;
      }
      return document.body;
    } catch {
      return null;
    }
  }

  focus(): void {
    try {
      this.editor?.focus?.();
      const target = this.target();
      if (target instanceof HTMLElement) target.focus();
    } catch {
      // Editor not mounted yet — typing still proceeds via state.
    }
  }

  moveCursor(line: number, column: number): void {
    // The caret mirror is shared with the Monaco driver: the editor
    // instance (when mounted) moves the visible caret; the synthetic
    // events themselves do not move it.
    try {
      const position = { lineNumber: Math.max(1, line), column: Math.max(1, column) };
      this.editor?.setPosition?.(position);
      this.editor?.revealPositionInCenterIfOutsideViewport?.(position);
    } catch {
      // Ignore — cursor mirroring is cosmetic.
    }
  }

  typeChar(char: string): void {
    try {
      if (char === "\n") {
        this.pressKey("Enter");
        return;
      }
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForChar(char));
    } catch {
      // A listener throwing must never stop the typing loop;
      // the file state is updated by the caller regardless.
    }
  }

  backspace(): void {
    try {
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForNamedKey("Backspace"));
    } catch {
      // Ignore — see typeChar.
    }
  }

  pressKey(key: KeyboardKey): void {
    try {
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForNamedKey(key));
    } catch {
      // Ignore — see typeChar.
    }
  }

  save(): void {
    try {
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForCtrl("s"), { ctrlKey: true });
    } catch {
      // Ignore — the workspace autosaves the file state separately.
    }
  }

  undo(): void {
    try {
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForCtrl("z"), { ctrlKey: true });
    } catch {
      // Ignore.
    }
  }

  find(): void {
    try {
      const target = this.target();
      if (!target) return;
      pressKeyOnTarget(target, keySpecForCtrl("f"), { ctrlKey: true });
    } catch {
      // Ignore.
    }
  }
}

/** In-memory driver used when no editor is mounted (and in tests). */
export class InMemoryKeyboardDriver implements KeyboardDriver {
  text = "";
  line = 1;
  column = 1;

  focus(): void {}
  moveCursor(line: number, column: number): void {
    this.line = line;
    this.column = column;
  }
  typeChar(char: string): void {
    if (char === "\n") {
      this.text += char;
      this.line += 1;
      this.column = 1;
    } else {
      this.text += char;
      this.column += 1;
    }
  }
  backspace(): void {
    this.text = this.text.slice(0, -1);
  }
  pressKey(key: KeyboardKey): void {
    if (key === "Enter") this.typeChar("\n");
    else if (key === "Backspace") this.backspace();
    else if (key === "Tab") this.typeChar("  ");
    else if (key === "ArrowLeft") this.column = Math.max(1, this.column - 1);
    else if (key === "ArrowRight") this.column += 1;
  }
  save(): void {}
  undo(): void {}
  find(): void {}
}

/**
 * Desktop driver: forwards keystrokes to the Tauri shell, which
 * types them OS-level (enigo) into the currently focused window.
 * Honest limits: enigo input is OS-level but still synthetic — it
 * is NOT a trusted HID device, and it types into whatever window
 * happens to be focused, so the user must focus the target app
 * first (the settings modal says so). In the browser every method
 * is a no-op with a warning, so picking this driver outside the
 * desktop app can never silently eat keystrokes — the file state is
 * still updated by the caller from the typing events, exactly as
 * with the other drivers. Human pacing (delays, bursts, typo +
 * correction) is done by the caller before each keystroke, so the
 * Rust side just types what it is given, one key at a time.
 */
export class TauriKeyboardDriver implements KeyboardDriver {
  private warned = false;

  private warnOnce(): boolean {
    if (typeof window === "undefined") return false;
    if ("__TAURI_INTERNALS__" in window) return true;
    if (!this.warned) {
      this.warned = true;
      console.warn(
        "[tauri] Desktop driver selected outside the desktop app — " +
          "keystrokes will not reach any window. Run CodeBona AI from " +
          "the desktop app to type OS-level."
      );
    }
    return false;
  }

  focus(): void {
    // OS focus is the user's job: focus the target app first.
  }
  moveCursor(): void {
    // The caret lives in the target app; nothing to move here.
  }
  typeChar(char: string): void {
    if (!this.warnOnce()) return;
    // Dynamic import keeps the Tauri API out of the web bundle.
    void import("@/lib/tauriBridge").then(({ tauriTypeText }) =>
      tauriTypeText(char)
    );
  }
  backspace(): void {
    if (!this.warnOnce()) return;
    void import("@/lib/tauriBridge").then(({ tauriPressKey }) =>
      tauriPressKey("Backspace")
    );
  }
  pressKey(key: KeyboardKey): void {
    if (!this.warnOnce()) return;
    void import("@/lib/tauriBridge").then(({ tauriPressKey }) =>
      tauriPressKey(key)
    );
  }
  save(): void {
    if (!this.warnOnce()) return;
    void import("@/lib/tauriBridge").then(({ tauriPressShortcut }) =>
      tauriPressShortcut("save")
    );
  }
  undo(): void {
    if (!this.warnOnce()) return;
    void import("@/lib/tauriBridge").then(({ tauriPressShortcut }) =>
      tauriPressShortcut("undo")
    );
  }
  find(): void {
    if (!this.warnOnce()) return;
    void import("@/lib/tauriBridge").then(({ tauriPressShortcut }) =>
      tauriPressShortcut("find")
    );
  }
}

/** Build the driver for a settings id. Unknown ids fall back to
 *  Monaco (the default), never to a driver that does not exist. */
export function createKeyboardDriver(
  id: KeyboardDriverId,
  editor: MonacoLikeEditor | null,
  resolveTarget?: () => HTMLElement | null
): KeyboardDriver {
  switch (id) {
    case "synthetic":
      return new SyntheticKeyboardDriver(editor, resolveTarget);
    case "memory":
      return new InMemoryKeyboardDriver();
    case "tauri":
      return new TauriKeyboardDriver();
    case "monaco":
    default:
      return new MonacoKeyboardDriver(editor);
  }
}

export interface ExecuteKeyboardScriptOptions {
  speed: TypingSpeed;
  /** Called for every executed action (for the activity feed). */
  onStep?: (step: KeyboardStep) => void;
  /** Called with the full typed text after each human-typing event. */
  onTypedText?: (typedSoFar: string, event: HumanTypingEvent) => void;
  /**
   * Deliberate human mistakes in the typing plan (default true).
   * The upload-retype path passes false: it retypes the user's
   * own file and is not a coding session.
   */
  mistakes?: boolean;
  signal?: AbortSignal;
  isPaused?: () => boolean;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function cursorForText(text: string): { line: number; column: number } {
  const lines = text.split("\n");
  return {
    line: lines.length,
    column: (lines[lines.length - 1]?.length ?? 0) + 1,
  };
}

/**
 * Execute a keyboard script through `driver`. Typing actions go
 * through the human typer (variable delays, bursts, typo + correction),
 * so the caret moves and text appears the way a person would produce
 * it. Returns the text typed by the `type` actions.
 */
export async function executeKeyboardScript(
  actions: KeyboardAction[],
  driver: KeyboardDriver,
  options: ExecuteKeyboardScriptOptions
): Promise<string> {
  const sleep = options.sleep ?? defaultSleep;
  let typed = "";

  const logStep = (label: string, key?: string) => {
    options.onStep?.({
      id: `kbd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      key,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    });
  };

  driver.focus();

  for (const action of actions) {
    if (options.signal?.aborted) break;

    if (action.kind === "type") {
      const events = planHumanTyping(action.text, options.speed, {
        mistakes: options.mistakes,
      });
      for (const event of events) {
        if (options.signal?.aborted) break;
        while (options.isPaused?.()) {
          if (options.signal?.aborted) break;
          await sleep(120);
        }
        if (options.signal?.aborted) break;
        await sleep(Math.max(0, event.delayMs));
        if (options.signal?.aborted) break;

        if (event.kind === "backspace") {
          typed = typed.slice(0, -1);
          driver.backspace();
          logStep("Backspace — fix typo", "Backspace");
        } else {
          typed += event.char;
          if (event.char === "\n") {
            driver.pressKey("Enter");
            logStep("Enter", "Enter");
          } else {
            driver.typeChar(event.char);
          }
        }
        const cursor = cursorForText(typed);
        driver.moveCursor(cursor.line, cursor.column);
        options.onTypedText?.(typed, event);
      }
      continue;
    }

    if (action.kind === "key") {
      driver.pressKey(action.key);
      logStep(action.key, action.key);
      if (action.key === "Enter") {
        typed += "\n";
        options.onTypedText?.(typed, { kind: "char", char: "\n", delayMs: 0 });
      }
      continue;
    }

    if (action.kind === "goto") {
      driver.moveCursor(action.line, action.column);
      logStep(describeKeyboardAction(action));
      continue;
    }

    if (action.kind === "save") {
      driver.save();
      logStep(describeKeyboardAction(action), "Ctrl+S");
      continue;
    }

    if (action.kind === "undo") {
      driver.undo();
      logStep(describeKeyboardAction(action), "Ctrl+Z");
      continue;
    }

    if (action.kind === "find") {
      driver.find?.();
      logStep(describeKeyboardAction(action), "Ctrl+F");
    }
  }

  return typed;
}

/** WPM for a speed preset — shared with the VS Code bridge. */
export function wpmForSpeed(speed: TypingSpeed): number {
  return HUMAN_TYPING_PRESETS[speed].wpm;
}
