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
import { ActivityEvent, AgentMode, AgentTask, SessionStatus } from "@/types/agent";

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
              resets. */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
              {`Task Library — Cycle ${taskCycle} · ${libraryTasks.filter((t) => t.done).length}/${libraryTasks.length} done`}
            </h3>
            {libraryTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 italic">
                Task history is loading…
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {libraryTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start gap-2 text-xs"
                    title={task.filePath}
                  >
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
                  </li>
                ))}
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
