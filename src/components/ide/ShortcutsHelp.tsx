"use client";

import { X, Keyboard } from "lucide-react";

/**
 * Phase 14 shortcut set, grouped. "Ctrl / Cmd" means Ctrl on
 * Windows/Linux, Cmd on macOS.
 *
 * IMPORTANT — where shortcuts fire: the workspace's global key
 * handler (page.tsx, Agent 5) guards every shortcut with
 * `isEditableTarget` — shortcuts do NOT fire while typing in
 * Monaco (`.monaco-editor`), an input, textarea, select, or
 * contenteditable element, so the editor keeps its own keys
 * (Ctrl+K is a Monaco chord prefix there). This sheet only
 * documents the set; it installs no key handler of its own.
 * Shortcuts marked "(code-only)" only exist while the fullscreen
 * code view is open. A shortcut whose action the integrator has
 * not wired yet is listed here as the target set — its menu /
 * palette entry is disabled until wired, it does not silently
 * do nothing.
 */
export interface ShortcutGroup {
  group: string;
  items: { keys: string; action: string }[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    group: "General",
    items: [
      { keys: "Ctrl / Cmd + K", action: "Open the command palette" },
      { keys: "Ctrl / Cmd + Shift + P", action: "Open the command palette (alias)" },
      { keys: "Ctrl / Cmd + P", action: "Quick Open — search files and switch to one" },
      { keys: "?", action: "Open this shortcuts cheat sheet" },
      { keys: "Esc", action: "Close menus, palette, file search, or this sheet" },
      { keys: "F11", action: "Toggle full screen" },
    ],
  },
  {
    group: "File",
    items: [
      { keys: "Ctrl / Cmd + S", action: "Save the current file" },
      { keys: "Ctrl / Cmd + Shift + S", action: "Save all files" },
    ],
  },
  {
    group: "Editing",
    items: [
      { keys: "Ctrl / Cmd + Z", action: "Undo" },
      { keys: "Ctrl / Cmd + Y", action: "Redo" },
      { keys: "Ctrl / Cmd + F", action: "Find in the current file" },
      { keys: "Ctrl / Cmd + H", action: "Replace in the current file" },
      { keys: "Ctrl / Cmd + /", action: "Toggle line comment" },
    ],
  },
  {
    group: "View",
    items: [
      { keys: "Ctrl / Cmd + B", action: "Toggle sidebar" },
      { keys: "Ctrl / Cmd + Shift + E", action: "Show Explorer" },
      { keys: "Ctrl / Cmd + Shift + F", action: "Global search (search in files)" },
      { keys: "Ctrl / Cmd + `", action: "Toggle terminal" },
    ],
  },
  {
    group: "Navigation",
    items: [
      { keys: "↑ / ↓ + Enter", action: "Move and choose in the palette and Quick Open" },
    ],
  },
  {
    group: "Code-only mode",
    items: [
      { keys: "Esc", action: "Exit code-only mode (back to the workspace)" },
      { keys: "Ctrl / Cmd + Alt + P", action: "Pause or resume typing (in code-only mode)" },
      { keys: "Ctrl / Cmd + Alt + X", action: "Stop typing (in code-only mode)" },
    ],
  },
];

/**
 * Keyboard-shortcuts cheat sheet: every shortcut in one place.
 * Opened from the command palette, the Help menu, or with "?".
 * It is a normal workspace overlay — never rendered in code-only
 * mode.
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
      <div className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-xl border border-zinc-700 bg-[#0b0c12] shadow-2xl">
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
        {SHORTCUT_GROUPS.map((g) => (
          <div key={g.group}>
            <p className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              {g.group}
            </p>
            <ul className="px-4 pb-1">
              {g.items.map((s) => (
                <li
                  key={`${g.group}-${s.keys}-${s.action}`}
                  className="flex items-center justify-between gap-3 py-2 border-b border-zinc-800/60 last:border-0"
                >
                  <span className="text-sm text-zinc-300">{s.action}</span>
                  <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-mono text-zinc-200">
                    {s.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="border-t border-zinc-800 px-4 py-2 text-[11px] leading-relaxed text-zinc-500">
          Shortcuts don’t fire while typing in the editor, an input, or
          a text field — the editor keeps its own keys there. Typing,
          pause, stop and speed are also on the editor header and in
          the command palette (Ctrl/Cmd+K).
        </p>
      </div>
    </div>
  );
}
