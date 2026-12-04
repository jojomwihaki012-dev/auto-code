"use client";

import React, { useState } from "react";
import { X, Sparkles, Clock, Coffee, AlertCircle, RefreshCw } from "lucide-react";
import { AgentMode, SessionConfig } from "@/types/agent";
import {
  MIN_SESSION_MINUTES,
  MAX_SESSION_MINUTES,
} from "@/hooks/useCodingSession";
import { pickNextLibraryTask } from "@/lib/libraryAgent";

interface SessionConfigModalProps {
  isOpen: boolean;
  agentMode: AgentMode;
  agentReason?: string;
  initialConfig: SessionConfig;
  isRunning: boolean;
  onClose: () => void;
  onStart: (config: SessionConfig) => void;
}

const PRESET_DURATIONS = [
  { label: "1h 30m", minutes: 90 },
  { label: "2h (Default)", minutes: 120 },
  { label: "4h", minutes: 240 },
  { label: "6h", minutes: 360 },
  { label: "10h (Max)", minutes: 600 },
];

const REST_PRESETS = [2, 3, 5, 10];

export function SessionConfigModal({
  isOpen,
  agentMode,
  agentReason,
  initialConfig,
  isRunning,
  onClose,
  onStart,
}: SessionConfigModalProps) {
  const [task, setTask] = useState(initialConfig.task);
  const [totalMinutes, setTotalMinutes] = useState(
    initialConfig.totalDurationMinutes
  );
  const [workMinutes, setWorkMinutes] = useState(
    initialConfig.workIntervalMinutes
  );
  const [restMinutes, setRestMinutes] = useState(
    initialConfig.restIntervalMinutes
  );
  const [selectedProjectTitle, setSelectedProjectTitle] = useState<string>("");

  const selectNewAutoTask = () => {
    const picked = pickNextLibraryTask();
    setTask(picked.taskDescription);
    setSelectedProjectTitle(picked.title);
  };

  // NOTE: the task is intentionally NOT auto-picked when the modal opens.
  // An earlier version replaced the user's task on every open; the parent
  // remounts this modal (via `key`) when it opens so the fields start from
  // the current session config, and "Choose Another Task" picks a new one
  // only when the user asks for it.
  if (!isOpen) return null;

  const formatHoursMinutes = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClose();
    onStart({
      task: task.trim() || initialConfig.task,
      totalDurationMinutes: totalMinutes,
      workIntervalMinutes: workMinutes,
      restIntervalMinutes: restMinutes,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Configure autonomous coding session" className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#0f1017] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-[#0b0c12]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            <h2 className="font-semibold text-white">
              Configure Autonomous Coding Session
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session settings"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Agent Mode Notice */}
          {agentMode === "live" ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <Sparkles className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <p>
                <strong>LIVE AI AGENT CONNECTED:</strong> CodeBona AI will use
                the server-side Gemini model to create/edit real project files,
                run permitted commands, and save progress to the workspace.
              </p>
            </div>
          ) : agentMode === "library" ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs text-purple-200">
              <Sparkles className="h-4 w-4 text-purple-400 shrink-0 mt-0.5" />
              <p>
                <strong>LIBRARY AGENT CONNECTED:</strong> CodeBona AI will
                search <code>codebona-library-agent.json</code> (23 recipes, 11
                templates) by task keywords, fill placeholders, and save real
                project files to the workspace. No API key required.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <p>
                <strong>DEMO MODE:</strong>{" "}
                {agentReason ||
                  "No server-side Gemini API key is configured. Set GEMINI_API_KEY in your server environment to enable the real AI coding agent."}
              </p>
            </div>
          )}

          {/* Task Input */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Coding Task
                </label>
                {selectedProjectTitle && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    Auto-selected: {selectedProjectTitle}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={selectNewAutoTask}
                className="inline-flex items-center gap-1 text-[11px] text-purple-300 hover:text-cyan-300 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Choose Another Task
              </button>
            </div>
            <textarea
              rows={3}
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="Describe what you want CodeBona AI to build, test, and refine..."
              className="w-full rounded-xl border border-zinc-800 bg-[#07070b] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-purple-500 transition"
            />
          </div>

          {/* Total Coding Duration */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-cyan-400" />
                Total Coding Duration
              </label>
              <span className="text-sm font-mono font-semibold text-cyan-300">
                {formatHoursMinutes(totalMinutes)}
              </span>
            </div>
            <input
              type="range"
              min={MIN_SESSION_MINUTES}
              max={MAX_SESSION_MINUTES}
              step={15}
              value={totalMinutes}
              onChange={(e) => setTotalMinutes(Number(e.target.value))}
              className="w-full accent-purple-500 cursor-pointer"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {PRESET_DURATIONS.map((preset) => (
                <button
                  type="button"
                  key={preset.minutes}
                  onClick={() => setTotalMinutes(preset.minutes)}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer ${
                    totalMinutes === preset.minutes
                      ? "bg-purple-600/25 border-purple-500 text-purple-200"
                      : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Work & Rest Intervals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-2">
                Work Interval (mins)
              </label>
              <input
                type="number"
                min={10}
                max={180}
                value={workMinutes}
                onChange={(e) =>
                  setWorkMinutes(Math.max(1, Number(e.target.value)))
                }
                className="w-full rounded-xl border border-zinc-800 bg-[#07070b] px-3 py-2 text-sm font-mono text-zinc-100 focus:outline-none focus:border-cyan-500"
              />
              <p className="text-[11px] text-zinc-500 mt-1">
                Default: 60 minutes (1 hour)
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <Coffee className="h-3.5 w-3.5 text-purple-400" />
                Rest Interval (mins)
              </label>
              <div className="flex gap-1.5 mb-2">
                {REST_PRESETS.map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setRestMinutes(m)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono border transition cursor-pointer ${
                      restMinutes === m
                        ? "bg-cyan-500/20 border-cyan-500 text-cyan-200"
                        : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={60}
                value={restMinutes}
                onChange={(e) =>
                  setRestMinutes(Math.max(1, Number(e.target.value)))
                }
                className="w-full rounded-xl border border-zinc-800 bg-[#07070b] px-3 py-1.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-zinc-400 hover:text-white transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] transition cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {isRunning ? "Restart Session" : "Start Coding"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
