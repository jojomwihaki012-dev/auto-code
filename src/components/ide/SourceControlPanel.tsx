"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  FileCode2,
  FileDiff,
  FileMinus,
  FilePlus,
  GitBranch,
  GitCompare,
  RefreshCw,
} from "lucide-react";
import type { FileNode } from "@/types/agent";

/**
 * SourceControlPanel — changed files, a line-based diff viewer, and
 * a change summary. HONESTY RULE (spec §11.6): this app has NO Git
 * backend in the browser — no git status, no commit history, no
 * branch, no remote. Nothing here pretends a commit, push, or sync
 * happened.
 *
 * The change list comes from the `changes` prop the integrator
 * supplies (initially: files modified in this session vs the last
 * loaded workspace snapshot). When `changes` is omitted and both
 * `files` + `previousFiles` are supplied, it is derived with the
 * exported `computeChangesFromTrees()`. The diff viewer compares
 * old vs new *text* only — no fake git metadata. Commit / Push /
 * Sync are DISABLED unless `gitAvailable` is true (default false),
 * with an explanation of what a real Git backend would be needed for.
 * No commit history is ever shown, because none exists.
 *
 * Normal-workspace UI only: render inside the `{!codeOnlyActive}`
 * gate. No typing indicators.
 *
 * Theme: sidebar bg #252526, borders #3c3c3c, text #cccccc,
 * secondary #858585, accent #007acc, success #4ec9b0,
 * warning #cca700, error #f14c4c.
 */

export type FileChangeStatus = "added" | "modified" | "deleted";

export interface FileChange {
  path: string;
  status: FileChangeStatus;
  language?: string;
  /** Content before the change (undefined for added files). */
  oldContent?: string;
  /** Content after the change (undefined for deleted files). */
  newContent?: string;
}

export interface ChangeSummary {
  added: number;
  modified: number;
  deleted: number;
  /** Total files changed. */
  filesChanged: number;
  linesAdded: number;
  linesRemoved: number;
}

export type DiffLineType = "context" | "added" | "removed";

export interface DiffLine {
  type: DiffLineType;
  oldLineNumber?: number;
  newLineNumber?: number;
  text: string;
}

function flattenFiles(files: FileNode[]): Map<string, FileNode> {
  const map = new Map<string, FileNode>();
  const walk = (nodes: FileNode[]) => {
    for (const node of nodes) {
      if (node.type === "file") map.set(node.path, node);
      else if (node.children) walk(node.children);
    }
  };
  walk(files);
  return map;
}

/**
 * Compute the change list between two FileNode trees (e.g. the last
 * loaded workspace snapshot vs the current tree). Content is compared
 * by string equality; a path present only in `current` is "added",
 * only in `previous` is "deleted", present in both with different
 * content is "modified". This is a session diff, not git status.
 */
export function computeChangesFromTrees(
  previousFiles: FileNode[],
  currentFiles: FileNode[],
): FileChange[] {
  const prev = flattenFiles(previousFiles);
  const curr = flattenFiles(currentFiles);
  const changes: FileChange[] = [];
  for (const [path, node] of curr) {
    const old = prev.get(path);
    if (!old) {
      changes.push({
        path,
        status: "added",
        language: node.language,
        newContent: node.content ?? "",
      });
    } else if ((old.content ?? "") !== (node.content ?? "")) {
      changes.push({
        path,
        status: "modified",
        language: node.language,
        oldContent: old.content ?? "",
        newContent: node.content ?? "",
      });
    }
  }
  for (const [path, node] of prev) {
    if (!curr.has(path)) {
      changes.push({
        path,
        status: "deleted",
        language: node.language,
        oldContent: node.content ?? "",
      });
    }
  }
  return changes.sort((a, b) => a.path.localeCompare(b.path));
}

function countDiffLines(oldText: string, newText: string): {
  added: number;
  removed: number;
} {
  const diff = computeDiff(oldText, newText);
  return {
    added: diff.filter((d) => d.type === "added").length,
    removed: diff.filter((d) => d.type === "removed").length,
  };
}

export function summarizeChanges(changes: FileChange[]): ChangeSummary {
  let added = 0;
  let modified = 0;
  let deleted = 0;
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const change of changes) {
    if (change.status === "added") added += 1;
    else if (change.status === "modified") modified += 1;
    else deleted += 1;
    const counts = countDiffLines(
      change.oldContent ?? "",
      change.newContent ?? "",
    );
    linesAdded += counts.added;
    linesRemoved += counts.removed;
  }
  return {
    added,
    modified,
    deleted,
    filesChanged: changes.length,
    linesAdded,
    linesRemoved,
  };
}

/**
 * Simple line-based diff (old vs new text). Uses an LCS table for
 * files up to 800 lines per side; larger files fall back to a
 * common-prefix / common-suffix diff so the panel never hangs on a
 * Long (5,000–17,500 char) file. Pure and deterministic.
 */
export function computeDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText === "" ? [] : oldText.split("\n");
  const newLines = newText === "" ? [] : newText.split("\n");
  if (oldLines.length === 0 && newLines.length === 0) return [];

  // Large-file fallback: common prefix + common suffix only.
  if (oldLines.length > 800 || newLines.length > 800) {
    let prefix = 0;
    while (
      prefix < oldLines.length &&
      prefix < newLines.length &&
      oldLines[prefix] === newLines[prefix]
    ) {
      prefix += 1;
    }
    let suffix = 0;
    while (
      suffix < oldLines.length - prefix &&
      suffix < newLines.length - prefix &&
      oldLines[oldLines.length - 1 - suffix] ===
        newLines[newLines.length - 1 - suffix]
    ) {
      suffix += 1;
    }
    const out: DiffLine[] = [];
    for (let i = 0; i < prefix; i++) {
      out.push({ type: "context", oldLineNumber: i + 1, newLineNumber: i + 1, text: oldLines[i] });
    }
    for (let i = prefix; i < oldLines.length - suffix; i++) {
      out.push({ type: "removed", oldLineNumber: i + 1, text: oldLines[i] });
    }
    for (let i = prefix; i < newLines.length - suffix; i++) {
      out.push({ type: "added", newLineNumber: i + 1, text: newLines[i] });
    }
    for (let i = 0; i < suffix; i++) {
      const oldIdx = oldLines.length - suffix + i;
      const newIdx = newLines.length - suffix + i;
      out.push({ type: "context", oldLineNumber: oldIdx + 1, newLineNumber: newIdx + 1, text: oldLines[oldIdx] });
    }
    return out;
  }

  // LCS dynamic programming table.
  const n = oldLines.length;
  const m = newLines.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        oldLines[i] === newLines[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      out.push({ type: "context", oldLineNumber: i + 1, newLineNumber: j + 1, text: oldLines[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "removed", oldLineNumber: i + 1, text: oldLines[i] });
      i += 1;
    } else {
      out.push({ type: "added", newLineNumber: j + 1, text: newLines[j] });
      j += 1;
    }
  }
  while (i < n) {
    out.push({ type: "removed", oldLineNumber: i + 1, text: oldLines[i] });
    i += 1;
  }
  while (j < m) {
    out.push({ type: "added", newLineNumber: j + 1, text: newLines[j] });
    j += 1;
  }
  return out;
}

export interface SourceControlPanelProps {
  /**
   * Change list supplied by the integrator (files modified in this
   * session vs the last loaded snapshot). Takes precedence over
   * deriving from `files` / `previousFiles`.
   */
  changes?: FileChange[];
  /** Current workspace tree; used with `previousFiles` to derive changes. */
  files?: FileNode[];
  /** Snapshot tree to compare `files` against (e.g. last loaded state). */
  previousFiles?: FileNode[];
  /** Open a changed file in the editor. */
  onOpenFile?: (path: string) => void;
  /** Ask the integrator to recompute the change list / snapshot. */
  onRefresh?: () => void;
  /**
   * Whether a real Git backend is available. Default false. Commit /
   * Push / Sync stay disabled until the integrator passes true AND
   * wires `onCommit` / `onPush` / `onSync` to a real backend.
   */
  gitAvailable?: boolean;
  onCommit?: () => void;
  onPush?: () => void;
  onSync?: () => void;
}

function statusIcon(status: FileChangeStatus) {
  if (status === "added")
    return <FilePlus className="h-3.5 w-3.5 shrink-0 text-[#4ec9b0]" />;
  if (status === "deleted")
    return <FileMinus className="h-3.5 w-3.5 shrink-0 text-[#f14c4c]" />;
  return <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#cca700]" />;
}

function statusLabel(status: FileChangeStatus): string {
  return status === "added" ? "A" : status === "deleted" ? "D" : "M";
}

export function SourceControlPanel({
  changes: changesProp,
  files,
  previousFiles,
  onOpenFile,
  onRefresh,
  gitAvailable = false,
  onCommit,
  onPush,
  onSync,
}: SourceControlPanelProps) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const derivedChanges = useMemo(() => {
    if (changesProp !== undefined) return changesProp;
    if (files && previousFiles) return computeChangesFromTrees(previousFiles, files);
    return [];
  }, [changesProp, files, previousFiles]);

  const summary = useMemo(
    () => summarizeChanges(derivedChanges),
    [derivedChanges],
  );

  const selected =
    derivedChanges.find((c) => c.path === selectedPath) ?? null;
  const diff = useMemo(
    () =>
      selected
        ? computeDiff(selected.oldContent ?? "", selected.newContent ?? "")
        : [],
    [selected],
  );

  const gitWired = gitAvailable && Boolean(onCommit || onPush || onSync);

  const gitButton = (
    label: string,
    handler: (() => void) | undefined,
    title: string,
  ) => (
    <button
      type="button"
      disabled={!gitAvailable || !handler}
      onClick={handler}
      title={title}
      className="rounded border border-[#3c3c3c] px-2 py-1 text-[11px] text-[#cccccc] hover:border-[#007acc] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
    >
      {label}
    </button>
  );

  return (
    <aside className="flex h-full w-full flex-col bg-[#252526] text-[#cccccc] select-none">
      <div className="flex items-center justify-between border-b border-[#3c3c3c] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider">
          Source Control
        </span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh change list"
            title="Refresh change list"
            className="text-[#858585] hover:text-[#cccccc] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="border-b border-[#3c3c3c] px-3 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
          <span>
            {summary.filesChanged} file{summary.filesChanged === 1 ? "" : "s"}{" "}
            changed this session
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-[#858585]">
          {summary.added} added · {summary.modified} modified ·{" "}
          {summary.deleted} deleted · +{summary.linesAdded} / −
          {summary.linesRemoved} lines
        </p>
        <div className="mt-2 flex items-center gap-2">
          {gitButton(
            "Commit",
            onCommit,
            gitAvailable
              ? "Commit the changes (real Git backend)"
              : "Disabled — no Git backend is connected",
          )}
          {gitButton(
            "Push",
            onPush,
            gitAvailable
              ? "Push commits (real Git backend)"
              : "Disabled — no Git backend is connected",
          )}
          {gitButton(
            "Sync",
            onSync,
            gitAvailable
              ? "Sync with the remote (real Git backend)"
              : "Disabled — no Git backend is connected",
          )}
        </div>
        {!gitWired && (
          <p className="mt-2 flex items-start gap-1.5 rounded border border-[#cca700]/40 bg-[#cca700]/10 px-2 py-1.5 text-[11px] leading-snug text-[#cca700]">
            <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              Git is not connected. This app has no Git backend in the
              browser, so Commit, Push, and Sync are disabled. They need a
              real Git backend or the VS Code bridge — nothing here has been
              committed or pushed.
            </span>
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {derivedChanges.length === 0 ? (
          <div className="px-3 py-3">
            <p className="text-xs text-[#cccccc]">No changes this session.</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#858585]">
              Files the AI or you change in this session will appear here,
              compared against the workspace as it was last loaded. This is
              a session change list, not git status — there is no repository
              connected.
            </p>
          </div>
        ) : (
          <>
            <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#858585]">
              Changed this session
            </p>
            <div className="py-1.5">
              {derivedChanges.map((change) => {
                const active = selectedPath === change.path;
                return (
                  <button
                    key={change.path}
                    type="button"
                    onClick={() => {
                      setSelectedPath(change.path);
                      onOpenFile?.(change.path);
                    }}
                    aria-pressed={active}
                    title={`${change.path} — ${change.status}`}
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs cursor-pointer ${
                      active
                        ? "bg-[#007acc]/20 text-white"
                        : "text-[#cccccc] hover:bg-[#2a2d2e]"
                    }`}
                  >
                    {statusIcon(change.status)}
                    <span className="min-w-0 flex-1 truncate font-mono">
                      {change.path}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#858585]">
                      {statusLabel(change.status)}
                    </span>
                  </button>
                );
              })}
            </div>

            {selected && (
              <div className="border-t border-[#3c3c3c]">
                <div className="flex items-center gap-2 px-3 py-2">
                  <GitCompare className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">
                    {selected.path}
                  </span>
                  <span className="shrink-0 text-[11px] text-[#858585]">
                    {selected.status}
                  </span>
                </div>
                {diff.length === 0 ? (
                  <p className="px-3 pb-3 text-[11px] text-[#858585]">
                    No line differences to show.
                  </p>
                ) : (
                  <div className="overflow-x-auto pb-2 font-mono text-[11px] leading-5">
                    {diff.map((line, idx) => (
                      <div
                        key={idx}
                        className={`flex gap-2 whitespace-pre px-3 ${
                          line.type === "added"
                            ? "bg-[#4ec9b0]/10 text-[#4ec9b0]"
                            : line.type === "removed"
                              ? "bg-[#f14c4c]/10 text-[#f14c4c]"
                              : "text-[#858585]"
                        }`}
                      >
                        <span className="w-8 shrink-0 text-right opacity-70">
                          {line.oldLineNumber ?? ""}
                        </span>
                        <span className="w-8 shrink-0 text-right opacity-70">
                          {line.newLineNumber ?? ""}
                        </span>
                        <span className="w-3 shrink-0 text-center">
                          {line.type === "added"
                            ? "+"
                            : line.type === "removed"
                              ? "−"
                              : " "}
                        </span>
                        <span className="min-w-0">{line.text || " "}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="border-t border-[#3c3c3c] px-3 py-2.5">
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[#858585]">
            <FileDiff className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>
              No commit history is shown because none is available to this
              app. The diff above compares file text only — old vs new —
              with no branch, author, or commit metadata.
            </span>
          </p>
        </div>
      </div>
    </aside>
  );
}
