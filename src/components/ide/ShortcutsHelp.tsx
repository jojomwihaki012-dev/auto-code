"use client";

import { X, Keyboard } from "lucide-react";

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Ctrl / Cmd + K", action: "Open the command palette" },
  { keys: "Ctrl / Cmd + P", action: "Search files and switch to one" },
  { keys: "?", action: "Open this shortcuts cheat sheet" },
  { keys: "Esc", action: "Exit code-only mode (back to the workspace)" },
  { keys: "Ctrl / Cmd + Alt + P", action: "Pause or resume typing (in code-only mode)" },
  { keys: "Ctrl / Cmd + Alt + X", action: "Stop typing (in code-only mode)" },
  { keys: "Esc", action: "Close the command palette, file search, or this sheet" },
  { keys: "↑ / ↓ + Enter", action: "Move and choose in the palette and file search" },
];

/**
 * Keyboard-shortcuts cheat sheet: every shortcut in one place.
 * Opened from the command palette or with "?". It is a normal
 * workspace overlay — never rendered in code-only mode.
 */
export function ShortcutsHelp({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-50 flex items-center justify-center px-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />
      <div className="relative w-full max-w-md rounded-xl border border-zinc-700 bg-[#0b0c12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Keyboard className="h-4 w-4 text-purple-400" />
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="px-4 py-2">
          {SHORTCUTS.map((s) => (
            <li
              key={`${s.keys}-${s.action}`}
              className="flex items-center justify-between gap-3 py-2 border-b border-zinc-800/60 last:border-0"
            >
              <span className="text-sm text-zinc-300">{s.action}</span>
              <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-mono text-zinc-200">
                {s.keys}
              </kbd>
            </li>
          ))}
        </ul>
        <p className="border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
          Typing, pause, stop and speed are also on the editor header and
          in the command palette (Ctrl/Cmd+K).
        </p>
      </div>
    </div>
  );
}
