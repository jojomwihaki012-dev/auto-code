/**
 * EditorTabs — the VS Code-style tab strip above the editor.
 *
 * Controlled component: it does NOT own the tab state. The workspace
 * page owns `openTabs`/`activePath` and passes callbacks; this file
 * only renders tabs and reports user intent (select / close / close
 * others / close all / reorder). Tab persistence helpers at the
 * bottom store only paths (never contents) in localStorage; the
 * integrator validates each restored path against the files tree and
 * drops missing ones silently.
 *
 * VS Code dark palette: tab bar #252526, active tab #1e1e1e, borders
 * #3c3c3c, text #cccccc, secondary text #858585, accent #007acc.
 */
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Braces,
  Database,
  File,
  FileCode,
  FileCode2,
  FileJson2,
  FileText,
  Palette,
  X,
} from "lucide-react";
import type { TypingDisplay } from "@/types/agent";

/** One open tab. `language` is a display hint for the file icon;
 *  the Monaco language id comes from the model registry instead. */
export interface EditorTabItem {
  path: string;
  language?: string;
}

export interface EditorTabsProps {
  openTabs: EditorTabItem[];
  activePath: string;
  /** Paths with unsaved manual edits. Accepts an array or a Set. */
  dirtyPaths: ReadonlySet<string> | readonly string[];
  onSelect: (path: string) => void;
  onClose: (path: string) => void;
  onCloseOthers: (path: string) => void;
  onCloseAll: () => void;
  /** Drag-to-reorder. When omitted, tabs are not draggable. */
  onReorder?: (fromIndex: number, toIndex: number) => void;
  /** File the AI is currently typing into, if any. Its tab gets a
   *  typing dot — only when `typingDisplay === "visible"`. */
  aiEditingPath?: string | null;
  typingDisplay?: TypingDisplay;
}

function fileNameOf(path: string): string {
  return path.split("/").pop() || path;
}

function iconForPath(path: string): {
  Icon: React.ComponentType<{ className?: string }>;
  className: string;
} {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "ts":
    case "tsx":
      return { Icon: FileCode2, className: "text-sky-400" };
    case "js":
    case "jsx":
      return { Icon: FileCode2, className: "text-yellow-300" };
    case "json":
      return { Icon: FileJson2, className: "text-amber-300" };
    case "md":
      return { Icon: FileText, className: "text-zinc-300" };
    case "css":
    case "scss":
      return { Icon: Palette, className: "text-cyan-300" };
    case "html":
      return { Icon: FileCode, className: "text-orange-400" };
    case "py":
      return { Icon: FileCode, className: "text-emerald-300" };
    case "java":
    case "php":
      return { Icon: FileCode, className: "text-rose-300" };
    case "sql":
      return { Icon: Database, className: "text-violet-300" };
    case "xml":
    case "svg":
      return { Icon: Braces, className: "text-lime-300" };
    case "txt":
      return { Icon: FileText, className: "text-zinc-400" };
    default:
      return { Icon: File, className: "text-zinc-400" };
  }
}

interface ContextMenuState {
  x: number;
  y: number;
  path: string;
}

export function EditorTabs({
  openTabs,
  activePath,
  dirtyPaths,
  onSelect,
  onClose,
  onCloseOthers,
  onCloseAll,
  onReorder,
  aiEditingPath,
  typingDisplay = "invisible",
}: EditorTabsProps) {
  const dirty = useMemo(
    () =>
      new Set(
        Array.isArray(dirtyPaths) ? dirtyPaths : [...dirtyPaths]
      ),
    [dirtyPaths]
  );
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Close the context menu on any outside click, scroll, or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const closeMenu = () => setMenu(null);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Open files"
      className="flex items-stretch bg-[#252526] border-b border-[#3c3c3c] overflow-x-auto shrink-0 min-h-9"
    >
      {openTabs.length === 0 && (
        <span className="px-3 py-2 text-xs text-[#858585] italic">
          No file open
        </span>
      )}
      {openTabs.map((tab, index) => {
        const isActive = tab.path === activePath;
        const isDirty = dirty.has(tab.path);
        const isAiEditing =
          aiEditingPath === tab.path && typingDisplay === "visible";
        const { Icon, className: iconClass } = iconForPath(tab.path);
        return (
          <div
            key={tab.path}
            role="tab"
            aria-selected={isActive}
            tabIndex={0}
            draggable={!!onReorder}
            onClick={() => onSelect(tab.path)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(tab.path);
              }
            }}
            onAuxClick={(e) => {
              // Middle-click closes the tab (VS Code behaviour).
              // auxclick (not mousedown) is the single handler, so a
              // middle-click closes exactly once.
              if (e.button === 1) {
                e.preventDefault();
                onClose(tab.path);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              // Keep the menu inside the viewport.
              const x = Math.min(e.clientX, window.innerWidth - 180);
              const y = Math.min(e.clientY, window.innerHeight - 140);
              setMenu({ x, y, path: tab.path });
            }}
            onDragStart={(e) => {
              if (!onReorder) return;
              setDragIndex(index);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(index));
            }}
            onDragOver={(e) => {
              if (!onReorder || dragIndex === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setDropIndex(index);
            }}
            onDragLeave={() => {
              if (dropIndex === index) setDropIndex(null);
            }}
            onDrop={(e) => {
              if (!onReorder || dragIndex === null) return;
              e.preventDefault();
              const from = dragIndex;
              const to = index;
              setDragIndex(null);
              setDropIndex(null);
              if (from !== to) onReorder(from, to);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setDropIndex(null);
            }}
            title={tab.path}
            className={`group relative flex items-center gap-1.5 px-3 py-2 text-xs font-mono whitespace-nowrap cursor-pointer select-none border-r border-[#3c3c3c] ${
              isActive
                ? "bg-[#1e1e1e] text-[#cccccc]"
                : "bg-[#252526] text-[#858585] hover:text-[#cccccc] hover:bg-[#2d2d2d]"
            } ${dropIndex === index && dragIndex !== null ? "border-l-2 border-l-[#007acc]" : ""} ${
              dragIndex === index ? "opacity-50" : ""
            }`}
          >
            {/* Active-tab accent line (VS Code shows it on top). */}
            {isActive && (
              <span className="absolute inset-x-0 top-0 h-px bg-[#007acc]" />
            )}
            <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
            <span className="truncate max-w-44">{fileNameOf(tab.path)}</span>
            {/* Typing dot: visible-gated, like every other typing
                indicator — invisible by default. */}
            {isAiEditing && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0"
                title="AI is typing in this file"
              />
            )}
            {/* Dirty dot replaces the close button until hover. */}
            {isDirty ? (
              <span className="flex items-center justify-center w-4 h-4 shrink-0">
                <span className="h-2 w-2 rounded-full bg-[#cccccc] group-hover:hidden" />
                <button
                  type="button"
                  aria-label={`Close ${fileNameOf(tab.path)}`}
                  title="Close"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose(tab.path);
                  }}
                  className="hidden group-hover:flex items-center justify-center w-4 h-4 rounded hover:bg-[#3c3c3c] text-[#858585] hover:text-[#cccccc] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Close ${fileNameOf(tab.path)}`}
                title="Close"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(tab.path);
                }}
                className={`flex items-center justify-center w-4 h-4 rounded hover:bg-[#3c3c3c] text-[#858585] hover:text-[#cccccc] cursor-pointer ${
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                }`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}

      {/* Context menu: Close / Close Others / Close All. */}
      {menu && (
        <div
          role="menu"
          className="fixed z-50 w-44 rounded-md border border-[#3c3c3c] bg-[#252526] py-1 shadow-xl"
          style={{ left: menu.x, top: menu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-1.5 text-left text-xs text-[#cccccc] hover:bg-[#007acc] hover:text-white cursor-pointer"
            onClick={() => {
              closeMenu();
              onClose(menu.path);
            }}
          >
            Close
          </button>
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-1.5 text-left text-xs text-[#cccccc] hover:bg-[#007acc] hover:text-white cursor-pointer"
            onClick={() => {
              closeMenu();
              onCloseOthers(menu.path);
            }}
          >
            Close Others
          </button>
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-1.5 text-left text-xs text-[#cccccc] hover:bg-[#007acc] hover:text-white cursor-pointer"
            onClick={() => {
              closeMenu();
              onCloseAll();
            }}
          >
            Close All
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tab restore (localStorage). Only paths are stored, never contents.
// The integrator validates each path against the restored files tree
// and drops missing paths silently (spec §10.5 risk #3).
// ---------------------------------------------------------------------------

export const EDITOR_TABS_STORAGE_KEY = "codebona.editor.tabs.v1";

export interface PersistedEditorTabs {
  version: 1;
  openPaths: string[];
  activePath: string | null;
}

const MAX_PERSISTED_TABS = 50;

/** Load persisted open tabs, or null when nothing valid is stored. */
export function loadPersistedTabs(): PersistedEditorTabs | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(EDITOR_TABS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1) return null;
    if (!Array.isArray(obj.openPaths)) return null;
    const openPaths = obj.openPaths
      .filter((p): p is string => typeof p === "string" && p.length > 0)
      .slice(0, MAX_PERSISTED_TABS);
    const activePath =
      typeof obj.activePath === "string" && obj.activePath.length > 0
        ? obj.activePath
        : null;
    return { version: 1, openPaths, activePath };
  } catch {
    return null;
  }
}

/** Persist the open-tab paths + active path. Best-effort; never throws. */
export function savePersistedTabs(
  openPaths: string[],
  activePath: string | null
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersistedEditorTabs = {
      version: 1,
      openPaths: openPaths.filter((p) => typeof p === "string" && p.length > 0).slice(0, MAX_PERSISTED_TABS),
      activePath,
    };
    window.localStorage.setItem(
      EDITOR_TABS_STORAGE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Storage full / unavailable — tabs simply are not restored.
  }
}
