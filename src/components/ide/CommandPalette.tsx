"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Command } from "lucide-react";

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  /** e.g. "Ctrl K" — shown on the right. */
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

/**
 * Command palette (Ctrl/Cmd+K): every common workspace action in
 * one searchable list — start/pause/stop, typing speed, code-only,
 * file search, shortcuts. Arrow keys move, Enter runs, Esc closes.
 * It never types into the editor: it is only rendered in the normal
 * workspace, and it closes before running a command.
 */
export function CommandPalette({ open, commands, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open ]);

  // Clamp the highlight to the filtered list without an effect
  // (calling setState inside an effect is a lint error here).
  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  if (!open) return null;

  const runCommand = (cmd: PaletteCommand) => {
    onClose();
    cmd.run();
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
                setActiveIndex((i) =>
                  Math.min(filtered.length - 1, i + 1)
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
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
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => runCommand(cmd)}
                      className={`w-full flex items-center justify-between gap-2 px-4 py-2 text-left text-sm transition cursor-pointer ${
                        active
                          ? "bg-purple-600/20 text-white"
                          : "text-zinc-300 hover:bg-zinc-800/60"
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
          ↑↓ to move · Enter to run · Esc to close
        </p>
      </div>
    </div>
  );
}
