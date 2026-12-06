"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CaseSensitive,
  FileCode2,
  Regex,
  Replace,
  Search,
  WholeWord,
  X,
} from "lucide-react";
import type { FileNode } from "@/types/agent";

/**
 * SearchPanel — GLOBAL text search across all files in the current
 * workspace (Ctrl+Shift+F). This is search-in-files, not Quick Open:
 * Quick Open (filename search, Ctrl/Cmd+P) lives in FileSearch.tsx.
 *
 * Self-contained and controlled-component friendly: the search runs
 * client-side over the `files` prop via the pure exported
 * `searchWorkspace()` (the integrator can reuse it); nothing is
 * fetched and no file is mutated here. Replace only calls the
 * `onReplace` / `onReplaceAll` callbacks — the integrator wires
 * those to the real save flow.
 *
 * Normal-workspace UI only: render inside the `{!codeOnlyActive}`
 * gate. No typing indicators.
 *
 * Theme: sidebar bg #252526, borders #3c3c3c, text #cccccc,
 * secondary #858585, accent #007acc.
 */

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
}

export interface SearchMatch {
  path: string;
  line: number; // 1-based
  column: number; // 1-based, start of the match
  lineText: string;
  /** Matched text (the query, or the regex match). */
  matchText?: string;
  /** 0-based offset of the match inside `lineText`. */
  matchStart?: number;
  /** Length of the match in characters. */
  matchLength?: number;
}

export interface SearchResultGroup {
  path: string;
  language?: string;
  matches: SearchMatch[];
}

/** Hard cap on matches returned by `searchWorkspace` (spec §10.2). */
export const SEARCH_RESULT_LIMIT = 200;
/** Debounce for the in-memory scan, so typing does not rescan per keystroke. */
export const SEARCH_DEBOUNCE_MS = 200;
/** Above this many files / characters the panel shows the large-workspace note. */
export const LARGE_WORKSPACE_FILES = 100;
export const LARGE_WORKSPACE_CHARS = 200_000;

export interface WorkspaceSearchStats {
  fileCount: number;
  totalChars: number;
  isLarge: boolean;
}

export function flattenSearchableFiles(
  files: FileNode[],
): { path: string; language?: string; content: string }[] {
  const out: { path: string; language?: string; content: string }[] = [];
  const walk = (nodes: FileNode[]) => {
    for (const node of nodes) {
      if (node.type === "file") {
        out.push({
          path: node.path,
          language: node.language,
          content: typeof node.content === "string" ? node.content : "",
        });
      } else if (node.children) {
        walk(node.children);
      }
    }
  };
  walk(files);
  return out;
}

export function workspaceSearchStats(files: FileNode[]): WorkspaceSearchStats {
  const flat = flattenSearchableFiles(files);
  const totalChars = flat.reduce((sum, f) => sum + f.content.length, 0);
  return {
    fileCount: flat.length,
    totalChars,
    isLarge:
      flat.length > LARGE_WORKSPACE_FILES || totalChars > LARGE_WORKSPACE_CHARS,
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchRegExp(
  query: string,
  options: SearchOptions,
): { regex: RegExp | null; error: string | null } {
  if (!query) return { regex: null, error: null };
  try {
    const pattern = options.useRegex ? query : escapeRegExp(query);
    const wrapped = options.wholeWord ? `\\b(?:${pattern})\\b` : pattern;
    const flags = options.caseSensitive ? "g" : "gi";
    return { regex: new RegExp(wrapped, flags), error: null };
  } catch (err) {
    return {
      regex: null,
      error: err instanceof Error ? err.message : "Invalid regular expression.",
    };
  }
}

/**
 * Pure global search over a FileNode tree. Returns matches in
 * tree order, capped at SEARCH_RESULT_LIMIT (200). An empty query
 * returns []. An invalid regex returns [] — use
 * `searchWorkspaceError()` to surface the error instead of guessing.
 */
export function searchWorkspace(
  files: FileNode[],
  query: string,
  options: SearchOptions = {},
): SearchMatch[] {
  if (!query) return [];
  const { regex } = buildSearchRegExp(query, options);
  if (!regex) return [];
  const results: SearchMatch[] = [];
  for (const file of flattenSearchableFiles(files)) {
    const lines = file.content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        // Guard against zero-length matches looping forever.
        if (m[0].length === 0) {
          regex.lastIndex += 1;
          continue;
        }
        results.push({
          path: file.path,
          line: i + 1,
          column: m.index + 1,
          lineText,
          matchText: m[0],
          matchStart: m.index,
          matchLength: m[0].length,
        });
        if (results.length >= SEARCH_RESULT_LIMIT) return results;
        if (regex.lastIndex >= lineText.length) break;
      }
    }
  }
  return results;
}

/** Returns the regex error for a query, or null when the query is valid. */
export function searchWorkspaceError(
  query: string,
  options: SearchOptions = {},
): string | null {
  if (!query) return null;
  return buildSearchRegExp(query, options).error;
}

/** Groups flat matches by file, preserving first-seen file order. */
export function groupSearchMatches(matches: SearchMatch[]): SearchResultGroup[] {
  const groups = new Map<string, SearchMatch[]>();
  for (const match of matches) {
    const list = groups.get(match.path);
    if (list) list.push(match);
    else groups.set(match.path, [match]);
  }
  return [...groups.entries()].map(([path, list]) => ({
    path,
    matches: list,
  }));
}

export interface SearchPanelProps {
  /** The workspace file tree; searched in memory, never fetched. */
  files: FileNode[];
  /** Controlled query (spec §10.2). Omit for uncontrolled use. */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Initial query when uncontrolled. */
  initialQuery?: string;
  /**
   * Open a result: the integrator sets the selected file and reveals
   * the matching line in the editor. (Task contract.)
   */
  onOpenResult: (path: string, line: number) => void;
  /** Alias for `onOpenResult` (spec §10.2 `onSelectMatch`). */
  onSelectMatch?: (match: SearchMatch) => void;
  /**
   * Replace ONE match. The panel never mutates files itself — the
   * integrator wires this to the real save flow. When omitted, the
   * replace buttons are disabled with an explanation.
   */
  onReplace?: (match: SearchMatch, replacement: string) => void;
  /** Replace ALL matches found. Same wiring rule as `onReplace`. */
  onReplaceAll?: (matches: SearchMatch[], replacement: string) => void;
  /** Set by the owner while a large-tree scan is running (optional). */
  isSearching?: boolean;
}

function HighlightedLine({ match }: { match: SearchMatch }) {
  const start = match.matchStart ?? 0;
  const length = match.matchLength ?? match.matchText?.length ?? 0;
  if (length <= 0 || start < 0 || start > match.lineText.length) {
    return <span className="truncate">{match.lineText}</span>;
  }
  return (
    <span className="truncate">
      {match.lineText.slice(0, start)}
      <mark className="rounded-sm bg-[#007acc]/50 text-white">
        {match.lineText.slice(start, start + length)}
      </mark>
      {match.lineText.slice(start + length)}
    </span>
  );
}

export function SearchPanel({
  files,
  query: controlledQuery,
  onQueryChange,
  initialQuery = "",
  onOpenResult,
  onSelectMatch,
  onReplace,
  onReplaceAll,
  isSearching: externalIsSearching,
}: SearchPanelProps) {
  const [internalQuery, setInternalQuery] = useState(initialQuery);
  const [replaceText, setReplaceText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const isControlled = controlledQuery !== undefined;
  const query = isControlled ? controlledQuery : internalQuery;

  const setQuery = (next: string) => {
    if (!isControlled) setInternalQuery(next);
    onQueryChange?.(next);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  // "Searching" while the debounced query lags the typed query.
  const isDebouncing = debouncedQuery !== query;

  const options: SearchOptions = { caseSensitive, wholeWord, useRegex };
  const regexError = searchWorkspaceError(debouncedQuery, options);
  const results = useMemo(
    () =>
      regexError
        ? []
        : searchWorkspace(files, debouncedQuery, options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, debouncedQuery, regexError, caseSensitive, wholeWord, useRegex],
  );
  const groups = useMemo(() => groupSearchMatches(results), [results]);
  const stats = useMemo(() => workspaceSearchStats(files), [files]);
  const isSearching = externalIsSearching ?? isDebouncing;
  const replaceWired = Boolean(onReplace) || Boolean(onReplaceAll);
  const searched = debouncedQuery.trim().length > 0;

  const openMatch = (match: SearchMatch) => {
    if (onSelectMatch) onSelectMatch(match);
    onOpenResult(match.path, match.line);
  };

  const toggle = (
    label: string,
    title: string,
    active: boolean,
    onClick: () => void,
    icon: React.ReactNode,
  ) => (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={title}
      className={`flex h-6 w-6 items-center justify-center rounded border cursor-pointer ${
        active
          ? "border-[#007acc] bg-[#007acc]/20 text-white"
          : "border-transparent text-[#858585] hover:text-[#cccccc]"
      }`}
    >
      {icon}
    </button>
  );

  return (
    <aside className="flex h-full w-full flex-col bg-[#252526] text-[#cccccc] select-none">
      <div className="border-b border-[#3c3c3c] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#cccccc]">
          Search
        </span>
      </div>

      <div className="flex flex-col gap-2 border-b border-[#3c3c3c] px-3 py-2.5">
        <div className="flex items-center gap-2 rounded border border-[#3c3c3c] bg-[#3c3c3c]/40 px-2 py-1.5 focus-within:border-[#007acc]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results.length > 0) {
                e.preventDefault();
                openMatch(results[0]);
              }
            }}
            placeholder="Search across all files…"
            aria-label="Search across all files"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#cccccc] placeholder:text-[#858585] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="text-[#858585] hover:text-[#cccccc] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 rounded border border-[#3c3c3c] bg-[#3c3c3c]/40 px-2 py-1.5 focus-within:border-[#007acc]">
          <Replace className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
          <input
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with…"
            aria-label="Replace with"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#cccccc] placeholder:text-[#858585] outline-none"
          />
        </div>

        <div className="flex items-center gap-1">
          {toggle(
            "Match case",
            "Match case",
            caseSensitive,
            () => setCaseSensitive((v) => !v),
            <CaseSensitive className="h-3.5 w-3.5" />,
          )}
          {toggle(
            "Match whole word",
            "Match whole word",
            wholeWord,
            () => setWholeWord((v) => !v),
            <WholeWord className="h-3.5 w-3.5" />,
          )}
          {toggle(
            "Use regular expression",
            "Use regular expression",
            useRegex,
            () => setUseRegex((v) => !v),
            <Regex className="h-3.5 w-3.5" />,
          )}
          <span className="ml-auto text-[11px] text-[#858585]">
            {searched && !regexError
              ? `${results.length} match${results.length === 1 ? "" : "es"}`
              : "Ctrl+Shift+F"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!replaceWired || results.length === 0}
            onClick={() => {
              if (results.length > 0) onReplace?.(results[0], replaceText);
            }}
            title={
              replaceWired
                ? "Replace the first match"
                : "Replace is not wired yet — the integrator must pass onReplace"
            }
            className="rounded border border-[#3c3c3c] px-2 py-1 text-[11px] text-[#cccccc] hover:border-[#007acc] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Replace
          </button>
          <button
            type="button"
            disabled={!replaceWired || results.length === 0}
            onClick={() => onReplaceAll?.(results, replaceText)}
            title={
              replaceWired
                ? `Replace all ${results.length} matches`
                : "Replace is not wired yet — the integrator must pass onReplaceAll"
            }
            className="rounded border border-[#3c3c3c] px-2 py-1 text-[11px] text-[#cccccc] hover:border-[#007acc] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            Replace All
          </button>
        </div>
        {!replaceWired && (
          <p className="text-[11px] leading-snug text-[#858585]">
            Replace is shown but disabled: it is not wired to the save flow
            yet. The integrator must pass `onReplace` / `onReplaceAll`.
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
        {regexError && (
          <p className="px-3 py-2 text-xs leading-snug text-[#f14c4c]">
            Invalid regular expression: {regexError}
          </p>
        )}

        {!searched && !regexError && (
          <p className="px-3 py-2 text-xs leading-relaxed text-[#858585]">
            Type to search the text of every file in this workspace. This is
            not filename search — for that, use Quick Open (Ctrl/Cmd+P).
          </p>
        )}

        {searched && !regexError && results.length === 0 && !isSearching && (
          <div className="px-3 py-3">
            <p className="text-xs text-[#cccccc]">
              No results for “{debouncedQuery}”.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#858585]">
              Try a different spelling, turn off Match case / Whole word, or
              check that the text is in a file in this workspace.
            </p>
          </div>
        )}

        {isSearching && searched && (
          <p className="px-3 py-2 text-xs text-[#858585]">Searching…</p>
        )}

        {groups.map((group) => {
          const isCollapsed = collapsed[group.path] ?? false;
          return (
            <div key={group.path}>
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({
                    ...prev,
                    [group.path]: !isCollapsed,
                  }))
                }
                aria-expanded={!isCollapsed}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[#cccccc] hover:bg-[#2a2d2e] cursor-pointer"
              >
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#4ec9b0]" />
                <span className="min-w-0 flex-1 truncate font-mono">
                  {group.path}
                </span>
                <span className="shrink-0 rounded-full bg-[#3c3c3c] px-1.5 py-0.5 text-[10px] text-[#cccccc]">
                  {group.matches.length}
                </span>
              </button>
              {!isCollapsed &&
                group.matches.map((match, idx) => (
                  <button
                    key={`${match.path}:${match.line}:${match.column}:${idx}`}
                    type="button"
                    onClick={() => openMatch(match)}
                    title={`${match.path}:${match.line}`}
                    className="flex w-full items-center gap-2 py-1 pl-8 pr-3 text-left text-xs text-[#cccccc] hover:bg-[#2a2d2e] cursor-pointer"
                  >
                    <span className="w-8 shrink-0 text-right font-mono text-[11px] text-[#858585]">
                      {match.line}
                    </span>
                    <HighlightedLine match={match} />
                  </button>
                ))}
            </div>
          );
        })}

        {results.length >= SEARCH_RESULT_LIMIT && (
          <p className="px-3 py-2 text-[11px] leading-relaxed text-[#cca700]">
            Showing the first {SEARCH_RESULT_LIMIT} matches. Narrow the query
            to see more.
          </p>
        )}
      </div>

      {stats.isLarge && (
        <p className="border-t border-[#3c3c3c] px-3 py-2 text-[11px] leading-relaxed text-[#858585]">
          Large workspace: {stats.fileCount} files,{" "}
          {(stats.totalChars / 1000).toFixed(0)}k characters. Search scans the
          loaded files in memory and is capped at {SEARCH_RESULT_LIMIT}{" "}
          matches.
        </p>
      )}
    </aside>
  );
}
