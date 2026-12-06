"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { TerminalLine } from "@/types/agent";

/**
 * Workspace-commands allow-list.
 *
 * MUST stay in sync with `PERMITTED_PREFIXES` in
 * `src/app/api/agent/command/route.ts`. The server re-validates every
 * command and is the authority — this client-side copy exists only so
 * the UI can reject disallowed input immediately, before anything is
 * sent. Never widen this list here without the matching, separately
 * reviewed server change.
 */
export const PERMITTED_COMMAND_PREFIXES = [
  "ls",
  "pwd",
  "node -v",
  "npm -v",
  "npm test",
  "npm run build",
  "npx tsc --noEmit",
] as const;

export const PERMITTED_COMMANDS_LABEL = PERMITTED_COMMAND_PREFIXES.join(", ");

/**
 * Characters / sequences that are never part of a plain allow-listed
 * command. The backend check is prefix-only and the command runs
 * through a shell (`child_process.exec`), so `npm test && <anything>`,
 * `ls | <anything>`, `$(...)`, `;`, redirections and globs would pass
 * the server's prefix test. This client validator is therefore
 * deliberately STRICTER than the backend: it rejects any shell
 * operator, substitution, redirection, quoting, glob or parent-dir
 * traversal, so only a bare allow-listed command plus plain
 * words/flags/paths is ever sent. The server still re-validates.
 */
const FORBIDDEN_PATTERN = /[;&|$`\\<>(){}*?~#'"\n\r]/;
const PARENT_DIR_PATTERN = /(^|[/\s])\.\.([/\s]|$)/;

export type CommandValidationResult =
  | { ok: true; command: string }
  | { ok: false; error: string };

/**
 * Validate a typed command against the allow-list.
 *
 * Returns `{ ok: true, command }` with the trimmed command, or
 * `{ ok: false, error }` with a human-readable reason. Rejects:
 * empty input, anything not starting with an allow-listed prefix
 * (exact match, or prefix followed by a space + arguments), and any
 * input containing shell metacharacters or `..` traversal. The
 * integrator/backend can share this helper; the server route remains
 * the authoritative check.
 */
export function validateCommand(raw: string): CommandValidationResult {
  const command = raw.trim();
  if (!command) {
    return { ok: false, error: "Enter a command." };
  }
  const permitted = PERMITTED_COMMAND_PREFIXES.some(
    (prefix) => command === prefix || command.startsWith(`${prefix} `)
  );
  if (!permitted) {
    return {
      ok: false,
      error:
        `Command not allowed. Allowed commands: ${PERMITTED_COMMANDS_LABEL}. ` +
        "Anything else is rejected and never sent to the server.",
    };
  }
  if (FORBIDDEN_PATTERN.test(command)) {
    return {
      ok: false,
      error:
        "Command contains characters that are not allowed " +
        "(shell operators, redirection, substitution, quotes or globs). " +
        `Allowed commands: ${PERMITTED_COMMANDS_LABEL}.`,
    };
  }
  if (PARENT_DIR_PATTERN.test(command)) {
    return {
      ok: false,
      error:
        "Parent-directory (..) paths are not allowed in workspace commands.",
    };
  }
  return { ok: true, command };
}

const HISTORY_STORAGE_KEY = "codebona:terminal-history-v1";
const MAX_HISTORY_ENTRIES = 50;

function loadHistory(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string").slice(0, MAX_HISTORY_ENTRIES)
      : [];
  } catch {
    return [];
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString("en-GB", { hour12: false });
}

function lineColorClass(type: TerminalLine["type"]): string {
  switch (type) {
    case "command":
      return "text-cyan-300 font-semibold";
    case "success":
      return "text-emerald-400";
    case "stderr":
      return "text-rose-400";
    case "info":
      return "text-purple-300";
    default:
      return "text-zinc-300";
  }
}

export interface TerminalPanelProps {
  lines: TerminalLine[];
  /**
   * Called with a command that already passed `validateCommand`.
   * The integrator wires this to `POST /api/agent/command` and feeds
   * the stdout/stderr back in through the `lines` prop. This component
   * never calls fetch itself. When omitted, the panel is read-only
   * (no input is rendered).
   */
  onCommand?: (command: string) => void;
  /** True while a command sent via `onCommand` is still running. */
  busy?: boolean;
}

export function TerminalPanel({ lines, onCommand, busy = false }: TerminalPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const localIdRef = useRef(0);
  // Lines this component itself appends: the echoed command and any
  // client-side validation error. Server results arrive via `lines`
  // from the parent — the integrator must NOT echo the command again.
  // Each local line records how many parent lines existed when it was
  // appended (`after`), so the merge below can put the echo BEFORE
  // the server result lines that arrive for the same command. The
  // old `[...lines, ...localLines]` put every local echo AFTER all
  // parent lines, so the newest output sat above the visible area
  // and the panel showed only the bare `$ pwd` echo.
  const [localLines, setLocalLines] = useState<
    { line: TerminalLine; after: number }[]
  >([]);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  // Index into `history` while navigating, or null when editing fresh input.
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const draftRef = useRef("");

  const allLines = useMemo(() => {
    const merged: TerminalLine[] = [];
    const locals = [...localLines].sort((a, b) => a.after - b.after);
    let li = 0;
    for (let i = 0; i <= lines.length; i++) {
      while (li < locals.length && locals[li].after <= i) {
        merged.push(locals[li].line);
        li++;
      }
      if (i < lines.length) merged.push(lines[i]);
    }
    return merged;
  }, [lines, localLines]);
  const interactive = typeof onCommand === "function";

  // Scroll the container itself to the bottom whenever lines change.
  // The old `scrollIntoView({ behavior: "smooth" })` on a sentinel
  // div never reliably landed on the newest lines (smooth scrolling
  // restarts on every render), so output stayed above the viewport.
  // An instant scrollTop assignment after render always shows the
  // latest output.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [allLines]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(history.slice(0, MAX_HISTORY_ENTRIES))
      );
    } catch {
      // sessionStorage unavailable (private mode, quota) — history
      // simply stays in memory for this page lifetime.
    }
  }, [history]);

  const appendLocalLine = (text: string, type: TerminalLine["type"]) => {
    localIdRef.current += 1;
    const line: TerminalLine = {
      id: `local-${Date.now()}-${localIdRef.current}`,
      text,
      type,
      timestamp: nowTime(),
    };
    // Remember the parent-line count at append time: the merge in
    // `allLines` inserts this line at that position, so an echo
    // lands before the server results for the same command.
    setLocalLines((prev) => [...prev, { line, after: lines.length }]);
  };

  const submit = () => {
    if (!interactive || busy) return;
    const result = validateCommand(value);
    if (!result.ok) {
      appendLocalLine(result.error, "stderr");
      return;
    }
    const command = result.command;
    setHistory((prev) => {
      if (prev[0] === command) return prev;
      return [command, ...prev].slice(0, MAX_HISTORY_ENTRIES);
    });
    setHistoryIndex(null);
    draftRef.current = "";
    setValue("");
    appendLocalLine(`$ ${command}`, "command");
    onCommand?.(command);
    inputRef.current?.focus();
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      if (history.length === 0) return;
      if (e.key === "ArrowUp") {
        const next =
          historyIndex === null ? 0 : Math.min(historyIndex + 1, history.length - 1);
        if (historyIndex === null) draftRef.current = value;
        setHistoryIndex(next);
        setValue(history[next]);
      } else {
        if (historyIndex === null) return;
        const next = historyIndex - 1;
        if (next < 0) {
          setHistoryIndex(null);
          setValue(draftRef.current);
        } else {
          setHistoryIndex(next);
          setValue(history[next]);
        }
      }
    }
  };

  return (
    <section className="h-full flex flex-col bg-[#1e1e1e]">
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1"
      >
        {allLines.map((line) => (
          <div key={line.id} className="flex items-start gap-2 leading-relaxed">
            <span className="text-[#858585] select-none shrink-0">
              [{line.timestamp}]
            </span>
            <span className={lineColorClass(line.type)}>{line.text}</span>
          </div>
        ))}
      </div>

      {interactive && (
        <div className="shrink-0 border-t border-[#3c3c3c] bg-[#252526]">
          <div className="flex items-center gap-2 px-3 py-2">
            <span className="font-mono text-xs text-[#007acc] select-none shrink-0">
              $
            </span>
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setHistoryIndex(null);
              }}
              onKeyDown={onInputKeyDown}
              disabled={busy}
              placeholder={
                busy
                  ? "Command running…"
                  : "Type an allow-listed command (↑/↓ for history)"
              }
              aria-label="Workspace command input"
              spellCheck={false}
              autoComplete="off"
              className="flex-1 min-w-0 bg-transparent font-mono text-xs text-[#cccccc] placeholder:text-[#858585] outline-none disabled:opacity-50"
            />
            {busy && (
              <span className="text-[10px] font-mono text-[#858585] shrink-0">
                running…
              </span>
            )}
          </div>
          <p className="px-3 pb-2 text-[10px] leading-relaxed text-[#858585]">
            Workspace commands — allow-listed only ({PERMITTED_COMMANDS_LABEL}).
            This is not a full OS terminal: there is no shell access, no PTY
            and no stdin. Native terminal integration is a separate
            desktop/extension capability.
          </p>
        </div>
      )}

      {!interactive && (
        <p className="shrink-0 px-3 py-2 border-t border-[#3c3c3c] bg-[#252526] text-[10px] leading-relaxed text-[#858585]">
          Workspace commands — allow-listed only ({PERMITTED_COMMANDS_LABEL}).
          This is not a full OS terminal: there is no shell access, no PTY
          and no stdin. Native terminal integration is a separate
          desktop/extension capability.
        </p>
      )}
    </section>
  );
}
