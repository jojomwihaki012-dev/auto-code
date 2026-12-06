"use client";

import type { TypingDisplay } from "@/types/agent";

/** Editor state shown in the status bar. No typing indicator is
 *  rendered unless `typingDisplay === "visible"` (see below). */
export type StatusBarEditorStatus = "ready" | "typing" | "paused" | "idle";
export type StatusBarSaveStatus = "idle" | "saving" | "saved";
export type VscodeBridgeStatus = "connected" | "disconnected" | "off";

export interface StatusBarProps {
  /** Path of the active file (shown truncated on the left). */
  filePath?: string;
  /** Monaco language id of the active file, e.g. "typescript". */
  language: string;
  /** 1-based cursor line / column in the active editor. */
  line: number;
  column: number;
  /** Spaces per tab / indent size. */
  tabSize: number;
  /** e.g. "UTF-8". */
  encoding: string;
  /** Line ending of the active file. */
  lineEnding: "LF" | "CRLF";
  /** Editor state. "typing"/"paused" are only displayed when
   *  `typingDisplay === "visible"` — in invisible mode (the
   *  default) they render as plain "Editor ready", so the status
   *  bar never leaks a typing indicator. */
  editorStatus: StatusBarEditorStatus;
  /** Autosave state, mirroring page.tsx `saveStatus`. */
  saveStatus: StatusBarSaveStatus;
  /** Epoch ms of the last successful auto-save, or null. */
  lastSavedAt?: number | null;
  /** VS Code bridge (ws://127.0.0.1:4545) state. "off" means the
   *  bridge has never been connected this session; "disconnected"
   *  means it was on and dropped. This is socket state only —
   *  it does NOT mean "in sync" (the bridge is a one-way typing
   *  pipe, see the spec §7.1). */
  vscodeBridgeStatus: VscodeBridgeStatus;
  /** Gating for typing indicators. Defaults to "invisible". */
  typingDisplay?: TypingDisplay;
  /** Optional honest diagnostics count. Omit (or pass undefined)
   *  when no real diagnostic source is wired — the segment is
   *  then hidden rather than showing a fabricated 0. */
  problemsCount?: { errors: number; warnings: number };
  /** Anti-idle keyboard signal (see antiIdle.ts). Pass only
   *  while a session is active — the segment is then shown in
   *  the normal workspace only, never in code-only mode (the
   *  status bar itself is inside the code-only gate). `active`
   *  means a pulse is being emitted on schedule; `enabled`
   *  false means the user turned it off; active false with
   *  enabled true means the session is paused by the user.
   *  `path` is "desktop" for the real OS-level F15 press and
   *  "browser" for synthetic DOM events, which do NOT reset OS
   *  idle timers. Omit the prop when no session is active. */
  antiIdle?: {
    active: boolean;
    enabled: boolean;
    pulseCount: number;
    path: "desktop" | "browser" | null;
  };
  /** Click handlers for the segments that open a view/setting.
   *  A segment without a handler renders as plain text (not a
   *  button), so nothing looks clickable that does nothing. */
  onClickLanguage?: () => void;
  onClickLineColumn?: () => void;
  onClickEncoding?: () => void;
  onClickLineEnding?: () => void;
  onClickSaveStatus?: () => void;
  onClickBridge?: () => void;
  onClickProblems?: () => void;
  onClickEditorStatus?: () => void;
  /** Toggle the anti-idle setting. The segment is a button only
   *  when this is supplied. */
  onClickAntiIdle?: () => void;
}

function Segment({
  label,
  title,
  onClick,
  children,
}: {
  label: string;
  title?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  if (!onClick) {
    return (
      <span title={title} aria-label={label} className="px-2 py-0.5 text-[var(--ide-text-secondary)]">
        {children}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      onClick={onClick}
      className="cursor-pointer rounded px-2 py-0.5 text-[var(--ide-text-secondary)] transition hover:bg-[var(--ide-hover-bg)] hover:text-[var(--ide-text)]"
    >
      {children}
    </button>
  );
}

/**
 * Bottom status bar. Purely presentational: every value comes from
 * props, the parent owns updates (cursor moves, saves, bridge
 * state). It renders NO git/branch info — there is no git source —
 * and no fabricated diagnostics: the problems segment only appears
 * when `problemsCount` is supplied.
 *
 * Normal-workspace UI only: render inside the
 * `{!codeOnlyActive && …}` gate in page.tsx, never on the
 * code-only screen.
 */
export function StatusBar({
  filePath,
  language,
  line,
  column,
  tabSize,
  encoding,
  lineEnding,
  editorStatus,
  saveStatus,
  lastSavedAt = null,
  vscodeBridgeStatus,
  typingDisplay = "invisible",
  problemsCount,
  antiIdle,
  onClickLanguage,
  onClickLineColumn,
  onClickEncoding,
  onClickLineEnding,
  onClickSaveStatus,
  onClickBridge,
  onClickProblems,
  onClickEditorStatus,
  onClickAntiIdle,
}: StatusBarProps) {
  const typingVisible = typingDisplay === "visible";
  // Invisible typing (default): never show typing/paused state.
  const shownEditorStatus: StatusBarEditorStatus =
    (editorStatus === "typing" || editorStatus === "paused") && !typingVisible
      ? "ready"
      : editorStatus;

  const editorLabel =
    shownEditorStatus === "typing"
      ? "Typing…"
      : shownEditorStatus === "paused"
        ? "Typing paused"
        : shownEditorStatus === "idle"
          ? "Editor idle"
          : "Editor ready";

  const saveLabel =
    saveStatus === "saving"
      ? "Saving…"
      : saveStatus === "saved"
        ? `Saved${
            lastSavedAt
              ? ` ${new Date(lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : ""
          }`
        : "Not saved yet";

  const bridgeLabel =
    vscodeBridgeStatus === "connected"
      ? "VS Code Bridge: connected"
      : vscodeBridgeStatus === "disconnected"
        ? "VS Code Bridge: disconnected"
        : "VS Code Bridge: off";

  // Anti-idle segment (only when a session is active — the prop
  // is omitted otherwise). Not a typing indicator: it says
  // whether the keyboard signal is being emitted, and it is
  // honest about the path — "desktop" is a real OS-level F15
  // press that can reset an OS idle timer; "browser" is
  // synthetic DOM events that cannot.
  const antiIdleLabel = antiIdle
    ? antiIdle.active
      ? `Anti-idle · F15 · ${antiIdle.pulseCount}`
      : antiIdle.enabled
        ? "Anti-idle paused"
        : "Anti-idle off"
    : null;
  const antiIdleTitle = antiIdle
    ? antiIdle.active
      ? antiIdle.path === "desktop"
        ? `Anti-idle active: real OS-level F15 press every minute via the desktop app (pulse ${antiIdle.pulseCount}). Click to turn off.`
        : `Anti-idle active: synthetic F15 DOM events every minute (pulse ${antiIdle.pulseCount}). These do NOT reset OS idle timers — use the desktop app for real anti-idle. Click to turn off.`
      : antiIdle.enabled
        ? "Anti-idle paused with the session — it resumes when the session resumes. Click to turn off."
        : "Anti-idle is off — the keyboard can idle during coding. Click to turn on."
    : undefined;

  return (
    <footer
      aria-label="Status bar"
      className="ide-statusbar flex h-6 w-full shrink-0 items-center justify-between gap-2 overflow-hidden border-t border-[var(--ide-border)] bg-[var(--ide-activity-bg)] px-1 font-mono text-[11px]"
    >
      <div className="flex min-w-0 items-center">
        <Segment label="Editor status" title={editorLabel} onClick={onClickEditorStatus}>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                shownEditorStatus === "typing"
                  ? "bg-[var(--ide-accent)]"
                  : shownEditorStatus === "paused"
                    ? "bg-[var(--ide-warning)]"
                    : "bg-[var(--ide-success)]"
              }`}
            />
            {editorLabel}
          </span>
        </Segment>
        {filePath && (
          <span className="truncate px-2 py-0.5 text-[var(--ide-text-secondary)]" title={filePath}>
            {filePath}
          </span>
        )}
        {problemsCount && (
          <Segment
            label={`Problems: ${problemsCount.errors} errors, ${problemsCount.warnings} warnings`}
            title="Open Problems"
            onClick={onClickProblems}
          >
            <span>
              <span className={problemsCount.errors > 0 ? "text-[var(--ide-error)]" : ""}>
                ✕ {problemsCount.errors}
              </span>{" "}
              <span className={problemsCount.warnings > 0 ? "text-[var(--ide-warning)]" : ""}>
                ⚠ {problemsCount.warnings}
              </span>
            </span>
          </Segment>
        )}
      </div>

      <div className="flex shrink-0 items-center">
        <Segment label={`Cursor: line ${line}, column ${column}`} title="Go to Line" onClick={onClickLineColumn}>
          Ln {line}, Col {column}
        </Segment>
        <Segment label={`Language: ${language}`} title="Change language (display only in Phase 1)" onClick={onClickLanguage}>
          {language}
        </Segment>
        <Segment label={`Indentation: ${tabSize} spaces`} title="Indentation" onClick={undefined}>
          Spaces: {tabSize}
        </Segment>
        <Segment label={`Encoding: ${encoding}`} title="Encoding" onClick={onClickEncoding}>
          {encoding}
        </Segment>
        <Segment label={`Line ending: ${lineEnding}`} title="Line ending" onClick={onClickLineEnding}>
          {lineEnding}
        </Segment>
        <Segment
          label={`Save status: ${saveLabel}`}
          title={
            lastSavedAt
              ? `Last auto-save at ${new Date(lastSavedAt).toLocaleTimeString()}`
              : "Workspace save status"
          }
          onClick={onClickSaveStatus}
        >
          <span className={saveStatus === "saved" ? "text-[var(--ide-success)]" : ""}>{saveLabel}</span>
        </Segment>
        <Segment label={bridgeLabel} title="VS Code Bridge — socket state only, not file sync" onClick={onClickBridge}>
          <span
            className={
              vscodeBridgeStatus === "connected"
                ? "text-[var(--ide-accent)]"
                : "text-[var(--ide-text-secondary)]"
            }
          >
            {vscodeBridgeStatus === "connected" ? "◉ Bridge" : "○ Bridge"}
          </span>
        </Segment>
        {antiIdle && antiIdleLabel && (
          <Segment label={antiIdleLabel} title={antiIdleTitle} onClick={onClickAntiIdle}>
            <span
              className={
                antiIdle.active
                  ? "text-[var(--ide-success)]"
                  : "text-[var(--ide-text-secondary)]"
              }
            >
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    antiIdle.active ? "bg-[var(--ide-success)]" : "bg-[var(--ide-warning)]"
                  }`}
                />
                {antiIdleLabel}
              </span>
            </span>
          </Segment>
        )}
      </div>
    </footer>
  );
}
