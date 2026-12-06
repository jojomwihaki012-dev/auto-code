/**
 * Breadcrumbs — the active file path as clickable segments, above the
 * editor (src > components > ide > CodeEditorPanel.tsx).
 *
 * Controlled component: it derives everything from `path` and reports
 * clicks through callbacks. Clicking a directory segment calls
 * `onNavigate` with that directory's path (the integrator reveals it
 * in the explorer / selects the nearest file under it); without
 * `onNavigate` the directory segments are display-only, never fake
 * navigation. The file segment calls `onSelectFile` when provided.
 *
 * Go to Line is prompt-based and calls `onGoToLine(line)` — the
 * integrator wires it to `editor.revealLine(line)` + `setPosition`.
 * Go to Definition uses Monaco's built-in `editor.action.revealDefinition`
 * (F12 works natively too); this component only exposes the button,
 * via `onGoToDefinition` — it does not reimplement the lookup.
 */
"use client";

import React from "react";
import { ChevronRight, CornerDownRight, FileCode2 } from "lucide-react";
import { languageForPath } from "@/lib/editorModels";

export interface BreadcrumbsProps {
  /** Active file path, slash-separated, e.g. "src/components/ide/CodeEditorPanel.tsx". */
  path: string;
  /** Monaco language id for the language label. Defaults to
   *  languageForPath(path) when omitted. */
  language?: string;
  /** Click a directory segment. Receives the directory path
   *  ("src/components"). Omit for display-only segments. */
  onNavigate?: (directoryPath: string) => void;
  /** Click the file segment. Omit to leave the file segment inert. */
  onSelectFile?: (filePath: string) => void;
  /** Go to Line action. Receives the 1-based line number from the
   *  prompt. Omit to hide the Go to Line button. */
  onGoToLine?: (line: number) => void;
  /** Go to Definition action (Monaco built-in). Omit to hide it. */
  onGoToDefinition?: () => void;
}

export function Breadcrumbs({
  path,
  language,
  onNavigate,
  onSelectFile,
  onGoToLine,
  onGoToDefinition,
}: BreadcrumbsProps) {
  const segments = path.split("/").filter((s) => s.length > 0);
  const dirs = segments.slice(0, -1);
  const fileName = segments[segments.length - 1] ?? path;
  const displayLanguage = language ?? languageForPath(path);

  const handleGoToLine = () => {
    if (!onGoToLine) return;
    const raw =
      typeof window !== "undefined"
        ? window.prompt("Go to line:", "1")
        : null;
    if (raw === null) return;
    const line = Math.floor(Number(raw));
    if (Number.isFinite(line) && line >= 1) onGoToLine(line);
  };

  return (
    <div className="flex items-center justify-between gap-2 bg-[#1e1e1e] border-b border-[#3c3c3c] px-3 h-8 shrink-0 text-xs font-mono">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-0.5 min-w-0 overflow-x-auto"
      >
        {segments.length === 0 && (
          <span className="text-[#858585]">No file selected</span>
        )}
        {dirs.map((dir, i) => {
          const dirPath = segments.slice(0, i + 1).join("/");
          const key = `dir-${dirPath}`;
          const label = (
            <>
              <span className="truncate max-w-32">{dir}</span>
              <ChevronRight className="h-3 w-3 text-[#858585] shrink-0" />
            </>
          );
          return onNavigate ? (
            <button
              key={key}
              type="button"
              onClick={() => onNavigate(dirPath)}
              title={`Go to ${dirPath}`}
              className="flex items-center gap-0.5 text-[#858585] hover:text-[#cccccc] cursor-pointer shrink-0"
            >
              {label}
            </button>
          ) : (
            <span
              key={key}
              title="Directory navigation is not wired up"
              className="flex items-center gap-0.5 text-[#858585] shrink-0"
            >
              {label}
            </span>
          );
        })}
        {segments.length > 0 &&
          (onSelectFile ? (
            <button
              type="button"
              onClick={() => onSelectFile(path)}
              title={path}
              className="flex items-center gap-1 text-[#cccccc] hover:text-white cursor-pointer min-w-0"
            >
              <FileCode2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{fileName}</span>
            </button>
          ) : (
            <span
              title={path}
              className="flex items-center gap-1 text-[#cccccc] min-w-0"
            >
              <FileCode2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{fileName}</span>
            </span>
          ))}
      </nav>

      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[#858585] uppercase">{displayLanguage}</span>
        {onGoToLine && (
          <button
            type="button"
            onClick={handleGoToLine}
            title="Go to Line… (Ctrl+G)"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[#858585] hover:text-[#cccccc] hover:bg-[#2d2d2d] cursor-pointer"
          >
            <CornerDownRight className="h-3 w-3" />
            Go to Line
          </button>
        )}
        {onGoToDefinition && (
          <button
            type="button"
            onClick={onGoToDefinition}
            title="Go to Definition (F12)"
            className="px-1.5 py-0.5 rounded text-[#858585] hover:text-[#cccccc] hover:bg-[#2d2d2d] cursor-pointer"
          >
            Go to Definition
          </button>
        )}
      </div>
    </div>
  );
}
