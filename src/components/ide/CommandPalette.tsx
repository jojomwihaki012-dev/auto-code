"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Command } from "lucide-react";

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  /** e.g. "Ctrl K" — shown on the right. */
  hint?: string;
  /** Disabled entries render greyed and cannot be run (Enter/click
   *  skip them). Use this for commands the integrator has not
   *  wired yet, instead of leaving a dead live-looking entry. */
  disabled?: boolean;
  run: () => void;
}

/**
 * New IDE commands (Phase 13/14) dispatched through the single
 * `onAction` callback — the same dispatch model as MenuBar.
 * They are ONLY added to the list when the integrator passes
 * `onAction`; without it, no new entry appears, so there are no
 * dead entries. When the integrator wires `onAction` it should
 * drop any duplicate of these from its own `commands` list
 * (e.g. its existing "Hide/Show terminal" entry).
 */
export type IdeCommandActionId =
  | "ide.toggle-sidebar"
  | "ide.toggle-terminal"
  | "ide.open-explorer"
  | "ide.open-search"
  | "ide.open-problems"
  | "ide.save"
  | "ide.save-all"
  | "ide.go-to-line"
  | "ide.run-tests"
  | "ide.build-project"
  | "ide.type-check";

export const IDE_COMMAND_DEFS: {
  actionId: IdeCommandActionId;
  label: string;
  group: string;
  hint?: string;
}[] = [
  { actionId: "ide.toggle-sidebar", label: "Toggle Sidebar", group: "View", hint: "Ctrl B" },
  { actionId: "ide.toggle-terminal", label: "Toggle Terminal", group: "View", hint: "Ctrl `" },
  { actionId: "ide.open-explorer", label: "Open Explorer", group: "View", hint: "Ctrl Shift E" },
  { actionId: "ide.open-search", label: "Open Search", group: "View", hint: "Ctrl Shift F" },
  { actionId: "ide.open-problems", label: "Open Problems", group: "View", hint: "Ctrl Shift M" },
  { actionId: "ide.save", label: "Save", group: "File", hint: "Ctrl S" },
  { actionId: "ide.save-all", label: "Save All", group: "File", hint: "Ctrl Shift S" },
  { actionId: "ide.go-to-line", label: "Go to Line…", group: "Go to", hint: "Ctrl G" },
  { actionId: "ide.run-tests", label: "Run Tests", group: "Run", hint: "npm test" },
  { actionId: "ide.build-project", label: "Build Project", group: "Run", hint: "npm run build" },
  { actionId: "ide.type-check", label: "Type Check", group: "Run", hint: "npx tsc --noEmit" },
];

interface CommandPaletteProps {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
  /**
   * Optional dispatch for the built-in IDE commands above. The
   * integrator owns the global key handler — Ctrl/Cmd+K toggles
   * this palette and Ctrl/Cmd+Shift+P is an alias for the same
   * open state (both set `open` via props, as today); this
   * component exposes no global key handler of its own.
   */
  onAction?: (actionId: IdeCommandActionId) => void;
  /** IDE actions the integrator has not wired yet — rendered
   *  visibly disabled. In particular, pass the Run actions here
   *  until they are wired to a real runner. */
  disabledActions?: IdeCommandActionId[];
}

/**
 * Command palette (Ctrl/Cmd+K, alias Ctrl/Cmd+Shift+P): every common
 * workspace action in one searchable list — start/pause/stop, typing
 * speed, code-only, file search, shortcuts, plus the IDE commands
 * above when `onAction` is supplied. Arrow keys move, Enter runs,
 * Esc closes. It never types into the editor: it is only rendered
 * in the normal workspace, and it closes before running a command.
 */
export function CommandPalette({ open, commands, onClose, onAction, disabledActions = [] }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const disabled = useMemo(() => new Set(disabledActions), [disabledActions]);

  // Built-in IDE commands, only when the integrator supplied a
  // dispatch for them — otherwise they would be dead entries.
  const allCommands = useMemo<PaletteCommand[]>(() => {
    if (!onAction) return commands;
    const extra: PaletteCommand[] = IDE_COMMAND_DEFS.map((def) => ({
      id: `ide:${def.actionId}`,
      label: def.label,
      group: def.group,
      hint: def.hint,
      disabled: disabled.has(def.actionId),
      run: () => onAction(def.actionId),
    }));
    return [...commands, ...extra];
  }, [commands, onAction, disabled]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands;
    // Match label, group, id and hint (so "ctrl s" finds Save).
    return allCommands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.hint ?? "").toLowerCase().includes(q)
    );
  }, [allCommands, query]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open ]);

  // Clamp the highlight to the filtered list without an effect
  // (calling setState inside an effect is a lint error here).
  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  // Keep the highlighted row visible while arrowing through a long list.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[data-active='true']");
    el?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, filtered.length]);

  if (!open) return null;

  const runCommand = (cmd: PaletteCommand) => {
    if (cmd.disabled) return;
    onClose();
    cmd.run();
  };

  // Arrow keys skip disabled entries.
  const move = (delta: 1 | -1) => {
    setActiveIndex((i) => {
      if (filtered.length === 0) return 0;
      let next = i;
      for (let steps = 0; steps < filtered.length; steps += 1) {
        next = (next + delta + filtered.length) % filtered.length;
        if (!filtered[next].disabled) return next;
      }
      return i;
    });
  };

  const groups = Array.from(new Set(filtered.map((c) => c.group)));
  let flatIndex = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />
      <div className="relative w-full max-w-lg rounded-xl border border-zinc-700 bg-[#0b0c12] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2.5">
          <Command className="h-4 w-4 text-purple-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                move(1);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                move(-1);
              } else if (e.key === "Enter") {
                e.preventDefault();
                const cmd = filtered[safeActiveIndex];
                if (cmd) runCommand(cmd);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Type a command — start, pause, speed, code-only…"
            aria-label="Search commands"
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
          />
          <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
            Esc
          </kbd>
        </div>
        <div
          ref={listRef}
          className="max-h-[50vh] overflow-y-auto py-1"
          role="listbox"
          aria-label="Commands"
        >
          {filtered.length === 0 && (
            <p className="px-4 py-3 text-sm text-zinc-500">
              No matching command.
            </p>
          )}
          {groups.map((group) => (
            <div key={group}>
              <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {group}
              </p>
              {filtered
                .filter((c) => c.group === group)
                .map((cmd) => {
                  flatIndex += 1;
                  const idx = flatIndex;
                  const active = idx === safeActiveIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      aria-disabled={cmd.disabled}
                      data-active={active}
                      onMouseEnter={() => {
                        if (!cmd.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => runCommand(cmd)}
                      className={`w-full flex items-center justify-between gap-2 px-4 py-2 text-left text-sm transition ${
                        cmd.disabled
                          ? "cursor-not-allowed text-zinc-600 opacity-60"
                          : active
                            ? "bg-purple-600/20 text-white cursor-pointer"
                            : "text-zinc-300 hover:bg-zinc-800/60 cursor-pointer"
                      }`}
                    >
                      <span>{cmd.label}</span>
                      {cmd.hint && (
                        <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                          {cmd.hint}
                        </kbd>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
        <p className="border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
          ↑↓ to move · Enter to run · Esc to close · Ctrl+Shift+P also opens this palette
        </p>
      </div>
    </div>
  );
}
