"use client";

import React, { useState } from "react";
import {
  Activity,
  Globe,
  CheckCircle2,
  Circle,
  Loader2,
  Monitor,
  Smartphone,
  RefreshCw,
} from "lucide-react";
import { ActivityEvent, AgentMode, AgentTask, CodingLength, SessionStatus, TypingSpeed } from "@/types/agent";
import { getRecipeEstimate } from "@/lib/libraryAgent";
import { formatEstimateDuration } from "@/lib/timeEstimates";
import { actualTimeKey, type ActualTimeMap } from "@/lib/actualTimes";

const SPEED_LABELS: Record<TypingSpeed, string> = {
  slow: "Slow",
  normal: "Natural",
  fast: "Fast",
};

interface RightPanelProps {
  agentMode: AgentMode;
  status: SessionStatus;
  currentTaskTitle: string | null;
  tasks: AgentTask[];
  activities: ActivityEvent[];
  previewHtml: string;
  /** All library recipes with their done state, seeded from the
      library — the agent never picks a done task twice in a cycle. */
  libraryTasks: { id: string; title: string; filePath: string; done: boolean }[];
  taskCycle: number;
  /** Current Human Mode speed — estimates update live with it. */
  typingSpeed: TypingSpeed;
  /** Human Mode off means files apply instantly: estimates read "Instant". */
  humanMode: boolean;
  /** Which length the estimates are for (Short / Long / Full). */
  codingLength: CodingLength;
  /** Measured per-file times from finished runs, if any. */
  actualTimes: ActualTimeMap;
}

export function RightPanel({
  agentMode,
  status,
  currentTaskTitle,
  tasks,
  activities,
  previewHtml,
  libraryTasks,
  taskCycle,
  typingSpeed,
  humanMode,
  codingLength,
  actualTimes,
}: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<"activity" | "preview">("activity");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [refreshKey, setRefreshKey] = useState(0);

  const completedTasks = tasks.filter((t) => t.status === "completed");
  const remainingTasks = tasks.filter((t) => t.status !== "completed");

  return (
    <aside className="h-full flex flex-col bg-[#0b0c12] border-l border-zinc-800/90 min-w-0">
      {/* Tabs */}
      <div className="h-10 px-2 border-b border-zinc-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab("activity")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
              activeTab === "activity"
                ? "bg-purple-600/20 text-purple-200 border border-purple-500/30"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Activity className="h-3.5 w-3.5 text-cyan-400" />
            AI Activity
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
              activeTab === "preview"
                ? "bg-cyan-600/20 text-cyan-200 border border-cyan-500/30"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-purple-400" />
            Preview
          </button>
        </div>

        {activeTab === "preview" && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              title="Desktop View"
              className={`p-1 rounded ${
                viewport === "desktop"
                  ? "text-cyan-400 bg-zinc-800"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              title="Mobile View"
              className={`p-1 rounded ${
                viewport === "mobile"
                  ? "text-cyan-400 bg-zinc-800"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              title="Refresh Preview"
              className="p-1 rounded text-zinc-500 hover:text-zinc-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      {activeTab === "activity" ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Current Task Card */}
          <div className="rounded-xl border border-zinc-800 bg-[#11121a] p-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Current Task
              </span>
              <span
                className={`text-[10px] font-mono ${
                  agentMode === "live"
                    ? "text-emerald-300"
                    : agentMode === "library"
                    ? "text-purple-300"
                    : "text-amber-300"
                }`}
              >
                {agentMode === "live"
                  ? "LIVE AGENT"
                  : agentMode === "library"
                  ? "LIBRARY AGENT"
                  : "DEMO MODE"}
              </span>
            </div>
            <p className="text-xs font-medium text-zinc-100">
              {status === "break"
                ? "Taking a scheduled rest break. Coding will resume automatically."
                : status === "paused"
                ? "Session paused by user."
                : status === "completed"
                ? "All scheduled coding time completed."
                : currentTaskTitle || "Waiting to start autonomous session..."}
            </p>
          </div>

          {/* Remaining Tasks */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Remaining Tasks ({remainingTasks.length})
            </h3>
            {remainingTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 italic">
                No pending tasks in queue.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {remainingTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start gap-2 text-xs text-zinc-300"
                  >
                    {task.status === "in_progress" ? (
                      <Loader2 className="h-3.5 w-3.5 text-cyan-400 animate-spin shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-zinc-600 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={
                        task.status === "in_progress"
                          ? "text-cyan-200 font-medium"
                          : "text-zinc-400"
                      }
                    >
                      {task.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Completed Tasks */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Completed ({completedTasks.length})
            </h3>
            {completedTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 italic">
                Completed tasks will appear here.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {completedTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start gap-2 text-xs text-zinc-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span className="line-through decoration-zinc-700">
                      {task.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Task Library — persistent record of done / pending tasks.
              The agent never picks a done task twice in a cycle; when
              every task is done, a new cycle starts and the list
              resets. Each recipe shows its per-file time estimate
              for the selected length at the current speed (live:
              change the speed and the numbers change), and the task
              total. A file with a measured run shows "Took …"
              instead — an estimate is never presented as a measured
              time. Estimates assume Human Mode on; with it off every
              file applies instantly. */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              {`Task Library — Cycle ${taskCycle} · ${libraryTasks.filter((t) => t.done).length}/${libraryTasks.length} done`}
            </h3>
            <p className="text-[10px] text-zinc-500 mb-2">
              {humanMode
                ? `Estimates at ${SPEED_LABELS[typingSpeed]} · ${codingLength === "full" ? "Full project" : codingLength === "short" ? "Short" : "Long"}`
                : "Human Mode off — files apply instantly"}
            </p>
            {libraryTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 italic">
                Task history is loading…
              </p>
            ) : (
              <ul className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {libraryTasks.map((task) => {
                  const estimate = getRecipeEstimate(
                    task.id,
                    codingLength,
                    typingSpeed,
                    humanMode
                  );
                  const allActual =
                    estimate !== null &&
                    estimate.files.length > 0 &&
                    estimate.files.every(
                      (f) => actualTimes[actualTimeKey(task.id, f.filePath)]
                    );
                  const actualTotalSeconds = allActual
                    ? estimate.files.reduce(
                        (t, f) =>
                          t +
                          (actualTimes[actualTimeKey(task.id, f.filePath)]
                            ?.seconds ?? 0),
                        0
                      )
                    : 0;
                  return (
                    <li key={task.id} title={task.filePath}>
                      <div className="flex items-start gap-2 text-xs">
                        {task.done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-zinc-600 shrink-0 mt-0.5" />
                        )}
                        <span
                          className={
                            task.done
                              ? "text-zinc-500 line-through decoration-zinc-700"
                              : "text-zinc-300"
                          }
                        >
                          {task.title}
                        </span>
                      </div>
                      {estimate && (
                        <div className="pl-[22px] mt-0.5 space-y-0.5">
                          {estimate.files.map((file) => {
                            const actual =
                              actualTimes[actualTimeKey(task.id, file.filePath)];
                            return (
                              <p
                                key={file.filePath}
                                className="text-[10px] leading-snug text-zinc-500 truncate"
                                title={`${file.filePath} · ${file.lines} lines · ${file.chars.toLocaleString()} chars`}
                              >
                                <span className="font-mono text-zinc-400">
                                  {file.filePath.split("/").pop()}
                                </span>
                                {` · ${file.lines} lines · ${file.chars.toLocaleString()} chars · `}
                                {actual ? (
                                  <span className="text-emerald-300/90">
                                    {`Took ${formatEstimateDuration(actual.seconds)}`}
                                    {actual.speed !== typingSpeed
                                      ? ` at ${SPEED_LABELS[actual.speed]}`
                                      : ""}
                                  </span>
                                ) : (
                                  <span>
                                    {humanMode
                                      ? `~${formatEstimateDuration(file.seconds)} est.`
                                      : "Instant"}
                                  </span>
                                )}
                              </p>
                            );
                          })}
                          {estimate.files.length > 1 && (
                            <p className="text-[10px] font-medium text-zinc-400">
                              {allActual
                                ? `Total: took ${formatEstimateDuration(actualTotalSeconds)}`
                                : humanMode
                                  ? `Total: ~${formatEstimateDuration(estimate.totalSeconds)} est.`
                                  : "Total: Instant"}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Live Activity Feed */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              Activity Log
            </h3>
            <div className="space-y-2">
              {activities.length === 0 ? (
                <p className="text-xs text-zinc-500 italic">
                  No activity recorded yet.
                </p>
              ) : (
                activities.slice(0, 15).map((ev) => (
                  <div
                    key={ev.id}
                    className="text-[11px] border-l-2 border-purple-500/40 pl-2.5 py-0.5"
                  >
                    <div className="flex items-center justify-between text-zinc-500">
                      <span className="uppercase font-mono text-[9px]">
                        {ev.type}
                      </span>
                      <span className="font-mono text-[9px]">
                        {ev.timestamp}
                      </span>
                    </div>
                    <p className="text-zinc-200">{ev.message}</p>
                    {ev.detail && (
                      <p className="text-zinc-500 font-mono text-[10px] truncate">
                        {ev.detail}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 bg-[#07070b] p-2 flex items-center justify-center overflow-hidden">
          <div
            className={`h-full bg-[#07070b] border border-zinc-800 rounded-lg overflow-hidden transition-all ${
              viewport === "mobile" ? "w-[360px] max-w-full" : "w-full"
            }`}
          >
            <iframe
              key={refreshKey}
              title="CodeBona Live Website Preview"
              srcDoc={previewHtml}
              sandbox="allow-scripts"
              className="w-full h-full border-0 bg-[#07070b]"
            />
          </div>
        </div>
      )}
    </aside>
  );
}
