"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileCode2, Search } from "lucide-react";

export interface SearchableFile {
  path: string;
  language: string;
}

interface FileSearchProps {
  open: boolean;
  files: SearchableFile[];
  onSelect: (path: string) => void;
  onClose: () => void;
}

/**
 * File search / quick switcher (Ctrl/Cmd+P): type part of a
 * filename or path, arrow through the matches, Enter to open it.
 * Matches anywhere in the path, so "app" finds
 * src/components/App.tsx. Normal workspace only — never in
 * code-only mode.
 */
export function FileSearch({ open, files, onSelect, onClose }: FileSearchProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? files.filter((f) => f.path.toLowerCase().includes(q))
      : files;
    return list.slice(0, 20);
  }, [files, query]);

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

  const choose = (path: string) => {
    onClose();
    onSelect(path);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search files"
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
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                const f = filtered[safeActiveIndex];
                if (f) choose(f.path);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Search files — type part of a name or path…"
            aria-label="Search files"
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
          />
          <kbd className="shrink-0 rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
            Esc
          </kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto py-1" role="listbox" aria-label="Files">
          {filtered.length === 0 && (
            <p className="px-4 py-3 text-sm text-zinc-500">
              No files match “{query}”.
            </p>
          )}
          {filtered.map((f, idx) => (
            <button
              key={f.path}
              type="button"
              role="option"
              aria-selected={idx === safeActiveIndex}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => choose(f.path)}
              className={`w-full flex items-center gap-2 px-4 py-2 text-left text-sm transition cursor-pointer ${
                idx === safeActiveIndex
                  ? "bg-purple-600/20 text-white"
                  : "text-zinc-300 hover:bg-zinc-800/60"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5 text-purple-400 shrink-0" />
              <span className="font-mono truncate">{f.path}</span>
              <span className="ml-auto shrink-0 text-[11px] text-zinc-500">
                {f.language}
              </span>
            </button>
          ))}
        </div>
        <p className="border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
          ↑↓ to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}
