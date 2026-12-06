"use client";

import React, { useEffect, useRef } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bug,
  CircleAlert,
  ListTree,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from "lucide-react";
import { TerminalLine } from "@/types/agent";
import { TerminalPanel } from "./TerminalPanel";

export type BottomPanelTab = "terminal" | "problems" | "output" | "debug";

/** VS Code-style tabs shown in the bottom panel, in display order. */
export const BOTTOM_PANEL_TABS: {
  id: BottomPanelTab;
  label: string;
}[] = [
  { id: "terminal", label: "Terminal" },
  { id: "problems", label: "Problems" },
  { id: "output", label: "Output" },
  { id: "debug", label: "Debug Console" },
];

/**
 * A single editor diagnostic. The integrator feeds these from a real
 * source only (Monaco model markers for the active model). Nothing in
 * this component invents diagnostics: an empty array renders the
 * honest "No problems detected" empty state.
 */
export interface EditorProblem {
  path: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  /** Where the diagnostic came from, e.g. "typescript" or "monaco". */
  source: string;
}

export const BOTTOM_PANEL_HEIGHT_STORAGE_KEY =
  "codebona:bottom-panel-height-v1";
export const BOTTOM_PANEL_MIN_HEIGHT = 80;
export const BOTTOM_PANEL_MAX_HEIGHT = 420;

export function clampBottomPanelHeight(px: number): number {
  return Math.min(
    BOTTOM_PANEL_MAX_HEIGHT,
    Math.max(BOTTOM_PANEL_MIN_HEIGHT, Math.round(px))
  );
}

export interface BottomPanelProps {
  activeTab: BottomPanelTab;
  onTabChange: (tab: BottomPanelTab) => void;
  /** Controlled height in px (clamped to 80–420 by the drag handle). */
  height: number;
  onHeightChange: (heightPx: number) => void;
  /** Hide the panel. The parent restores it (its existing toggle). */
  onClose: () => void;
  /** Terminal log lines (session activity + command output). */
  terminalLines: TerminalLine[];
  /**
   * Wired by the integrator to `POST /api/agent/command`. Only
   * allow-listed commands reach it — `TerminalPanel` validates first.
   * Omit for a read-only terminal.
   */
  onCommand?: (command: string) => void;
  /** True while a command sent via `onCommand` is still running. */
  commandBusy?: boolean;
  /**
   * Actual editor diagnostics only. Defaults to `[]`, which renders
   * "No problems detected" — never fabricated errors.
   */
  problems?: EditorProblem[];
  /** Jump to a problem: integrator opens the file and reveals the line. */
  onOpenProblem?: (path: string, line: number) => void;
  /** AI activity / build output lines fed by the integrator. */
  outputLines?: TerminalLine[];
  /** Debug console lines fed by the integrator (empty = no session). */
  debugLines?: TerminalLine[];
  /**
   * Clear the log of the given tab. Problems has no clear action —
   * diagnostics are live editor state, not a log, so the clear button
   * is hidden on that tab.
   */
  onClearTab?: (tab: BottomPanelTab) => void;
}

function lineColorClass(type: TerminalLine["type"]): string {
  switch (type) {
    case "command":
      return "text-cyan-300 font-semibold";
    case "success":
      return "text-emerald-400";
    case "stderr":
      return "text-rose-400";
    case "info":
      return "text-purple-300";
    default:
      return "text-[#cccccc]";
  }
}

/** Scrollable mono log with auto-scroll, shared by Output/Debug tabs. */
function LogLines({
  lines,
  emptyMessage,
}: {
  lines: TerminalLine[];
  emptyMessage: string;
}) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines]);

  if (lines.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-4">
        <p className="font-mono text-xs text-[#858585]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1">
      {lines.map((line) => (
        <div key={line.id} className="flex items-start gap-2 leading-relaxed">
          <span className="text-[#858585] select-none shrink-0">
            [{line.timestamp}]
          </span>
          <span className={lineColorClass(line.type)}>{line.text}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}

function ProblemsTab({
  problems,
  onOpenProblem,
}: {
  problems: EditorProblem[];
  onOpenProblem?: (path: string, line: number) => void;
}) {
  if (problems.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-4">
        <p className="font-mono text-xs text-[#858585]">No problems detected.</p>
        <p className="mt-1 text-[11px] text-[#858585]">
          Diagnostics from the editor appear here when they are reported.
        </p>
      </div>
    );
  }

  // Group by file, preserving first-appearance order.
  const grouped = new Map<string, EditorProblem[]>();
  for (const problem of problems) {
    const list = grouped.get(problem.path) ?? [];
    list.push(problem);
    grouped.set(problem.path, list);
  }

  return (
    <div className="flex-1 overflow-y-auto p-2">
      {[...grouped.entries()].map(([path, items]) => (
        <div key={path} className="mb-2">
          <div className="flex items-center gap-2 px-2 py-1 text-[11px] font-semibold text-[#cccccc]">
            <ListTree className="h-3.5 w-3.5 text-[#858585]" />
            <span className="font-mono truncate">{path}</span>
            <span className="text-[#858585] font-mono">({items.length})</span>
          </div>
          {items.map((problem, i) => (
            <button
              key={`${problem.path}:${problem.line}:${problem.column}:${i}`}
              type="button"
              onClick={() => onOpenProblem?.(problem.path, problem.line)}
              title={`${problem.path}:${problem.line}:${problem.column} — click to open`}
              className="w-full flex items-start gap-2 px-2 py-1 text-left text-xs rounded hover:bg-[#2a2d2e] focus-visible:outline-2 focus-visible:outline-[#007acc]"
            >
              {problem.severity === "error" ? (
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              )}
              <span className="font-mono text-[#858585] shrink-0 select-none">
                {problem.line}:{problem.column}
              </span>
              <span className="text-[#cccccc] break-words">{problem.message}</span>
              <span className="ml-auto font-mono text-[10px] text-[#858585] shrink-0">
                {problem.source}
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function BottomPanel({
  activeTab,
  onTabChange,
  height,
  onHeightChange,
  onClose,
  terminalLines,
  onCommand,
  commandBusy = false,
  problems = [],
  onOpenProblem,
  outputLines = [],
  debugLines = [],
  onClearTab,
}: BottomPanelProps) {
  const dragRef = useRef<{
    startY: number;
    startHeight: number;
  } | null>(null);

  // Persist the controlled height so the integrator can restore it on
  // mount via BOTTOM_PANEL_HEIGHT_STORAGE_KEY. The parent owns the
  // value; this only records it.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        BOTTOM_PANEL_HEIGHT_STORAGE_KEY,
        String(clampBottomPanelHeight(height))
      );
    } catch {
      // localStorage unavailable — height still works for this session.
    }
  }, [height]);

  const onDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startHeight: height };
    const onMove = (ev: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      onHeightChange(
        clampBottomPanelHeight(drag.startHeight + (drag.startY - ev.clientY))
      );
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const errorCount = problems.filter((p) => p.severity === "error").length;
  const warningCount = problems.filter((p) => p.severity === "warning").length;
  const problemBadge = problems.length > 0 ? ` (${problems.length})` : "";
  const clearableTab = activeTab !== "problems";

  return (
    <section
      className="flex flex-col shrink-0 bg-[#1e1e1e] border-t border-[#3c3c3c] text-[#cccccc]"
      style={{ height: `${clampBottomPanelHeight(height)}px` }}
      aria-label="Bottom panel"
    >
      {/* Resize handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Drag to resize bottom panel"
        title="Drag to resize bottom panel"
        onMouseDown={onDragStart}
        className="h-1 shrink-0 bg-[#1e1e1e] hover:bg-[#007acc] cursor-row-resize transition-colors"
      />

      {/* Tab bar */}
      <div className="h-9 shrink-0 px-2 bg-[#252526] border-b border-[#3c3c3c] flex items-center gap-1">
        {BOTTOM_PANEL_TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center gap-1.5 px-3 h-9 text-[11px] font-medium border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#007acc] ${
                active
                  ? "text-[#cccccc] border-[#007acc] bg-[#1e1e1e]"
                  : "text-[#858585] border-transparent hover:text-[#cccccc]"
              }`}
            >
              {tab.id === "terminal" && (
                <TerminalIcon className="h-3.5 w-3.5" />
              )}
              {tab.id === "problems" && (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {tab.id === "debug" && <Bug className="h-3.5 w-3.5" />}
              {tab.label}
              {tab.id === "problems" && problemBadge}
            </button>
          );
        })}

        <div className="ml-auto flex items-center gap-1">
          {problems.length > 0 && (
            <span className="mr-2 font-mono text-[10px] text-[#858585]" title="Problems">
              <span className="text-rose-400">{errorCount} errors</span>
              {" · "}
              <span className="text-amber-400">{warningCount} warnings</span>
            </span>
          )}
          {clearableTab && onClearTab && (
            <button
              type="button"
              onClick={() => onClearTab(activeTab)}
              title={`Clear ${activeTab} output`}
              aria-label={`Clear ${activeTab} output`}
              className="p-1.5 rounded text-[#858585] hover:text-[#cccccc] hover:bg-[#2a2d2e] focus-visible:outline-2 focus-visible:outline-[#007acc]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Hide panel"
            aria-label="Hide bottom panel"
            className="p-1.5 rounded text-[#858585] hover:text-[#cccccc] hover:bg-[#2a2d2e] focus-visible:outline-2 focus-visible:outline-[#007acc]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 min-h-0 flex flex-col">
        {activeTab === "terminal" && (
          <TerminalPanel
            lines={terminalLines}
            onCommand={onCommand}
            busy={commandBusy}
          />
        )}
        {activeTab === "problems" && (
          <ProblemsTab problems={problems} onOpenProblem={onOpenProblem} />
        )}
        {activeTab === "output" && (
          <LogLines
            lines={outputLines}
            emptyMessage="No output yet — AI activity and build output will appear here."
          />
        )}
        {activeTab === "debug" && (
          <LogLines
            lines={debugLines}
            emptyMessage="No debug session is running — debug console output will appear here when a session is active."
          />
        )}
      </div>
    </section>
  );
}
