"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, FileCode2, Search } from "lucide-react";

export interface SearchableFile {
  path: string;
  language: string;
}

interface FileSearchProps {
  open: boolean;
  files: SearchableFile[];
  onSelect: (path: string) => void;
  onClose: () => void;
  /**
   * Recently opened file paths (most recent first), supplied by
   * the parent. Shown as a "Recently opened" section while the
   * query is empty. Paths not present in `files` are dropped
   * silently. Omit to hide the section.
   */
  recentFiles?: string[];
}

type ListItem = { kind: "recent" | "result"; file: SearchableFile };

function fileName(path: string): string {
  const i = path.lastIndexOf("/");
  return i >= 0 ? path.slice(i + 1) : path;
}

function dirName(path: string): string {
  const i = path.lastIndexOf("/");
  return i >= 0 ? path.slice(0, i) : "";
}

/**
 * Rank a file against the query (lower = better):
 *  0 exact filename match, 1 filename starts with query,
 *  2 filename contains query, 3 path contains query, 4 no match.
 * Within a rank, shorter paths (closer to the root) come first.
 * Filename matches always beat path-only matches, so "App" finds
 * src/components/App.tsx before src/App.test.tsx's directory noise.
 */
function rankFile(file: SearchableFile, q: string): number {
  const name = fileName(file.path).toLowerCase();
  const path = file.path.toLowerCase();
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 2;
  if (path.includes(q)) return 3;
  return 4;
}

/**
 * Quick Open (Ctrl/Cmd+P): search files by filename/path ONLY —
 * no content search here (that is the SearchPanel, another
 * component). Type part of a filename or path, arrow through the
 * matches, Enter to open it. Normal workspace only — never in
 * code-only mode.
 */
export function FileSearch({ open, files, onSelect, onClose, recentFiles }: FileSearchProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const byPath = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);

  const items = useMemo<ListItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      // Ranked filename-first results, capped at 20.
      return files
        .map((f) => ({ file: f, rank: rankFile(f, q) }))
        .filter((r) => r.rank < 4)
        .sort((a, b) => a.rank - b.rank || a.file.path.length - b.file.path.length)
        .slice(0, 20)
        .map((r) => ({ kind: "result" as const, file: r.file }));
    }
    // Empty query: recent files first, then the full list.
    const recent: ListItem[] = (recentFiles ?? [])
      .map((p) => byPath.get(p))
      .filter((f): f is SearchableFile => Boolean(f))
      .slice(0, 5)
      .map((file) => ({ kind: "recent" as const, file }));
    const recentPaths = new Set(recent.map((r) => r.file.path));
    const rest: ListItem[] = files
      .filter((f) => !recentPaths.has(f.path))
      .slice(0, Math.max(0, 20 - recent.length))
      .map((file) => ({ kind: "result" as const, file }));
    return [...recent, ...rest];
  }, [files, query, recentFiles, byPath]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [open ]);

  // Clamp the highlight to the list without an effect (calling
  // setState inside an effect is a lint error here).
  const safeActiveIndex =
    items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);

  // Keep the highlighted row visible while arrowing.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[data-active='true']");
    el?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, items.length]);

  if (!open) return null;

  const choose = (path: string) => {
    onClose();
    onSelect(path);
  };

  // Arrow keys wrap around the list (Up from the top lands on the
  // last row, Down from the bottom lands on the first).
  const move = (delta: 1 | -1) => {
    setActiveIndex((i) =>
      items.length === 0 ? 0 : (i + delta + items.length) % items.length
    );
  };

  const showRecentHeading = query.trim() === "" && items.some((it) => it.kind === "recent");
  const showResultsHeading =
    query.trim() === "" && showRecentHeading && items.some((it) => it.kind === "result");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Open — search files"
      className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />
      <div className="relative w-full max-w-lg rounded-xl border border-zinc-700 bg-[#0b0c12] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2.5">
          <Search className="h-4 w-4 text-purple-400 shrink-0" />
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
                const item = items[safeActiveIndex];
                if (item) choose(item.file.path);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search files — type part of a name or path…"
            aria-label="Search files by name or path"
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
          />
          <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
            Esc
          </kbd>
        </div>
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto py-1" role="listbox" aria-label="Files">
          {items.length === 0 && (
            <p className="px-4 py-3 text-sm text-zinc-500">
              No files match “{query}”.
            </p>
          )}
          {showRecentHeading && (
            <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Recently opened
            </p>
          )}
          {items.map((item, idx) => {
            const isFirstResult =
              showResultsHeading && item.kind === "result" && (idx === 0 || items[idx - 1].kind === "recent");
            const dir = dirName(item.file.path);
            return (
              <div key={`${item.kind}-${item.file.path}`}>
                {isFirstResult && (
                  <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Files
                  </p>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={idx === safeActiveIndex}
                  data-active={idx === safeActiveIndex}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => choose(item.file.path)}
                  className={`w-full flex items-center gap-2 px-4 py-2 text-left text-sm transition cursor-pointer ${
                    idx === safeActiveIndex
                      ? "bg-purple-600/20 text-white"
                      : "text-zinc-300 hover:bg-zinc-800/60"
                  }`}
                >
                  {item.kind === "recent" ? (
                    <Clock className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                  ) : (
                    <FileCode2 className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                  )}
                  <span className="min-w-0 flex items-baseline gap-1.5">
                    <span className="font-mono truncate">{fileName(item.file.path)}</span>
                    {dir && (
                      <span className="shrink-0 truncate font-mono text-[11px] text-zinc-500">{dir}</span>
                    )}
                  </span>
                  <span className="ml-auto shrink-0 text-[11px] text-zinc-500">
                    {item.file.language}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <p className="border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
          ↑↓ to move (wraps) · Enter to open · Esc to close · filename matches first
        </p>
      </div>
    </div>
  );
}
