"use client";

import React, { useMemo, useState } from "react";
import { X, Sparkles, Clock, Coffee, AlertCircle, RefreshCw } from "lucide-react";
import { AgentMode, CodingLength, KeyboardDriverId, SessionConfig, TypingSpeed } from "@/types/agent";
import { KEYBOARD_DRIVERS } from "@/lib/keyboardAutomation";
import { isTauriApp } from "@/lib/tauriBridge";
import { findRecipeForTask, getRecipeEstimate } from "@/lib/libraryAgent";
import { formatEstimateDuration } from "@/lib/timeEstimates";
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
  /** Current Human Mode speed — the estimate updates with it. */
  typingSpeed: TypingSpeed;
  /** Human Mode off means files apply instantly. */
  humanMode: boolean;
}

const PRESET_DURATIONS = [
  { label: "1h 30m", minutes: 90 },
  { label: "2h (Default)", minutes: 120 },
  { label: "4h", minutes: 240 },
  { label: "6h", minutes: 360 },
  { label: "10h (Max)", minutes: 600 },
];

const REST_PRESETS = [2, 3, 5, 10];

const CODING_LENGTHS: {
  id: CodingLength;
  label: string;
  desc: string;
}[] = [
  {
    id: "short",
    label: "Short",
    desc: "The original short recipe — a quick look.",
  },
  {
    id: "long",
    label: "Long",
    desc: "The full file, several hundred lines (default).",
  },
  {
    id: "full",
    label: "Full project",
    desc: "Long file + its supporting files (types, data, tests).",
  },
];

export function SessionConfigModal({
  isOpen,
  agentMode,
  agentReason,
  initialConfig,
  isRunning,
  onClose,
  onStart,
  typingSpeed,
  humanMode,
}: SessionConfigModalProps) {
  const [task, setTask] = useState(initialConfig.task);
  const [codingLength, setCodingLength] = useState<CodingLength>(
    initialConfig.codingLength ?? "long"
  );
  // Code-only screen: while a session is coding, only code is on
  // screen — no panels, headers, labels or status bar. On by
  // default; Esc exits back to the normal workspace.
  const [codeOnlyMode, setCodeOnlyMode] = useState(
    initialConfig.codeOnlyMode ?? true
  );
  // Keep-alive: heartbeat + wake lock + resume state while a
  // session runs, so a long file is never killed mid-typing by
  // the screen sleeping or the tab being hidden. On by default.
  const [keepAliveEnabled, setKeepAliveEnabled] = useState(
    initialConfig.keepAliveEnabled ?? true
  );
  // Anti-idle: while a session runs, press F15 once a minute so
  // the keyboard does not register as idle. F15 types no
  // character and triggers no shortcut. In the desktop app that
  // is a real OS-level key event (enigo) and can reset an OS
  // idle timer; in the browser it is synthetic DOM events only
  // and cannot stop the screen locking. On by default; it stops
  // when the session is paused by the user, stops, or completes.
  const [antiIdleEnabled, setAntiIdleEnabled] = useState(
    initialConfig.antiIdleEnabled ?? true
  );
  // Human mistakes: while typing, occasionally make a realistic
  // slip — a transposed or mistyped identifier, a duplicated
  // word, a late closing bracket/semicolon — and then fix it
  // with real Backspace / retype, the way a person does. On by
  // default. The final file is always exactly the intended
  // content; a mistake is never left in a saved file. The
  // estimate does not include the few seconds a fix costs.
  const [humanErrorsEnabled, setHumanErrorsEnabled] = useState(
    initialConfig.humanErrorsEnabled ?? true
  );
  // Keyboard driver: how keystrokes reach the editor. Monaco is the
  // default (most reliable in this app); Synthetic dispatches real
  // DOM key events to the editor element (isTrusted: false — they
  // cannot leave the page). HID is shown disabled: a web page
  // cannot create a trusted OS-level HID device. The "tauri"
  // driver (OS-level typing via the desktop shell) is only offered
  // inside the desktop app; in the browser it is hidden and the
  // note below explains why.
  const inTauri = isTauriApp();
  const [keyboardDriver, setKeyboardDriver] = useState<KeyboardDriverId>(
    initialConfig.keyboardDriver ?? "monaco"
  );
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

  // Time estimate for the task as currently written, at the chosen
  // length and the current Human Mode speed. Resolves as the user
  // types or picks another task; null for free-text / Live tasks,
  // which have no library recipe and therefore no per-file
  // estimate (they are estimated live while typing instead).
  const estimate = useMemo(() => {
    const recipe = findRecipeForTask(task);
    if (!recipe) return null;
    return getRecipeEstimate(recipe.id, codingLength, typingSpeed, humanMode);
  }, [task, codingLength, typingSpeed, humanMode]);
  const speedLabel =
    typingSpeed === "slow"
      ? "Slow"
      : typingSpeed === "normal"
        ? "Natural"
        : "Fast";

  const selectNewAutoTask = () => {
    // pickNextLibraryTask() with no args falls back to the legacy
    // localStorage list; it returns null when every task is done,
    // in which case there is no fresh task to suggest — keep the
    // current task instead of repeating one silently.
    const picked = pickNextLibraryTask();
    if (!picked) return;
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
      codingLength,
      codeOnlyMode,
      keepAliveEnabled,
      antiIdleEnabled,
      humanErrorsEnabled,
      keyboardDriver,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Configure autonomous coding session" className="w-full max-w-xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-zinc-800 bg-[#0f1017] shadow-2xl">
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

          {/* Coding length — how much code to type per task.
              Long is the default. Applies when the session starts
              (and to auto-selected follow-up tasks); changing it
              mid-session does not rebuild the plan being typed. */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-2">
              Coding length
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Coding length">
              {CODING_LENGTHS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCodingLength(option.id)}
                  aria-pressed={codingLength === option.id}
                  className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    codingLength === option.id
                      ? "border-purple-500 bg-purple-600/20"
                      : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                  }`}
                >
                  <span className={`block text-sm font-medium ${codingLength === option.id ? "text-purple-200" : "text-zinc-200"}`}>
                    {option.label}
                    {option.id === "long" && (
                      <span className="ml-1.5 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300">
                        DEFAULT
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                    {option.desc}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1.5">
              A Long file takes a real session to type at human speed —
              plan for at least an hour. “Stop after file” stops cleanly
              after the current long file.
            </p>
          </div>

          {/* Estimated time — plan before starting: the total for
              this task at the chosen length and current speed, with
              a per-file breakdown. Same calibrated rates as the
              Task Library and the live ETA, so the numbers agree.
              Estimates assume Human Mode on; with it off files
              apply instantly. Actual time varies with pauses,
              breaks and typos — this is a plan, not a promise. */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              Estimated time
              <span className="ml-auto font-mono text-sm font-semibold text-cyan-300">
                {estimate === null
                  ? "—"
                  : humanMode
                    ? `~${formatEstimateDuration(estimate.totalSeconds)}`
                    : "Instant"}
              </span>
            </div>
            {estimate === null ? (
              <p className="mt-1.5 text-[11px] leading-snug text-zinc-500">
                No library recipe matches this task, so there is no
                estimate to show — custom and Live tasks are estimated
                live while typing instead.
              </p>
            ) : (
              <>
                <ul className="mt-2 space-y-1">
                  {estimate.files.map((file) => (
                    <li
                      key={file.filePath}
                      className="flex items-baseline justify-between gap-2 text-[11px] text-zinc-400"
                    >
                      <span className="font-mono truncate" title={file.filePath}>
                        {file.filePath}
                      </span>
                      <span className="shrink-0 text-zinc-500">
                        {`${file.lines} lines · ${file.chars.toLocaleString()} chars · `}
                        {humanMode
                          ? `~${formatEstimateDuration(file.seconds)} est.`
                          : "Instant"}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] leading-snug text-zinc-500">
                  {humanMode
                    ? `At ${speedLabel} with Human Mode on. Pauses, breaks and typos make the real time longer.`
                    : "Human Mode is off — files apply instantly, so there is nothing to wait for."}
                </p>
                {humanMode && estimate.totalSeconds > totalMinutes * 60 && (
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-px" />
                    This is longer than your {formatHoursMinutes(totalMinutes)}{" "}
                    session — the session will stop before the file
                    finishes. Raise the duration above, or pick Short.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Code-only screen — while a session is coding, only code
              is on screen: no panels, headers, labels, terminal or
              status bar. On by default. Esc exits back to the normal
              workspace; Ctrl/Cmd+Alt+P pauses or resumes typing and
              Ctrl/Cmd+Alt+X stops typing. Turn it off and the
              session runs in the normal workspace instead. */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3">
            <div>
              <span className="block text-xs font-medium text-zinc-200">
                Code-only screen
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                While coding, only code is on screen — nothing else.
                Esc exits. Ctrl/Cmd+Alt+P pauses, Ctrl/Cmd+Alt+X stops typing.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={codeOnlyMode}
              aria-label="Code-only screen"
              onClick={() => setCodeOnlyMode((v) => !v)}
              className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                codeOnlyMode
                  ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                  : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
              }`}
            >
              {codeOnlyMode ? "On" : "Off"}
            </button>
          </div>

          {/* Keep-alive — heartbeat every 30s, Screen Wake Lock,
              and a resume state so a reload / tab close / network
              drop picks up exactly where typing stopped. On by
              default. Turning it off stops the heartbeat and the
              wake lock; the auto-save still runs, so nothing is
              lost. It cannot keep a closed browser alive, and it
              never extends a trial or subscription. */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3">
            <div>
              <span className="block text-xs font-medium text-zinc-200">
                Keep coding alive
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                Heartbeat + wake lock + resume after reload, so a long
                file is never killed mid-typing. It can’t keep a closed
                browser alive, and it never extends your trial.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={keepAliveEnabled}
              aria-label="Keep coding alive"
              onClick={() => setKeepAliveEnabled((v) => !v)}
              className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                keepAliveEnabled
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
              }`}
            >
              {keepAliveEnabled ? "On" : "Off"}
            </button>
          </div>

          {/* Anti-idle — one harmless F15 press a minute while a
              session runs, so the keyboard does not register as
              idle during long coding runs. F15 is normally
              unbound: it types no character, moves no caret and
              triggers no shortcut. In the desktop app the press
              is a real OS-level key event (enigo) and can reset
              an OS idle timer; in the browser it is synthetic DOM
              events only (isTrusted: false) and cannot stop the
              screen locking or the machine sleeping — use the
              desktop app for real anti-idle. Stops when the
              session is paused by the user, stops, or completes;
              it keeps signalling through work/rest breaks. */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3">
            <div>
              <span className="block text-xs font-medium text-zinc-200">
                Anti-idle keyboard signal
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                Press F15 once a minute while coding, so the keyboard
                never looks idle. Real OS-level signal in the desktop
                app; synthetic events only in the browser.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={antiIdleEnabled}
              aria-label="Anti-idle keyboard signal"
              onClick={() => setAntiIdleEnabled((v) => !v)}
              className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                antiIdleEnabled
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
              }`}
            >
              {antiIdleEnabled ? "On" : "Off"}
            </button>
          </div>

          {/* Human mistakes — occasionally make a realistic slip
              while typing (a transposed or mistyped identifier, a
              duplicated word, a late closing bracket/semicolon)
              and then fix it with real Backspace / retype, the
              way a person does. The slip is visible in the typing
              stream while it happens; the finished file is always
              exactly the intended code, and a mistake is never
              left in a saved file. No new UI is added while
              coding: in invisible typing mode the fix is logged
              like any other Backspace, and nothing shows in
              code-only mode. */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-3">
            <div>
              <span className="block text-xs font-medium text-zinc-200">
                Make mistakes &amp; fix them
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                Slip like a human about once every few dozen lines,
                then correct it. The finished file is always exact.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={humanErrorsEnabled}
              aria-label="Make mistakes and fix them"
              onClick={() => setHumanErrorsEnabled((v) => !v)}
              className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                humanErrorsEnabled
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
              }`}
            >
              {humanErrorsEnabled ? "On" : "Off"}
            </button>
          </div>

          {/* Keyboard driver — how keystrokes reach the editor.
              Monaco (default) is the most reliable in this app.
              Synthetic dispatches real DOM keydown / keypress /
              keyup events to the editor element, with the right
              key/code/modifiers — but they are synthetic
              (isTrusted: false), Monaco does not insert text from
              them, and they cannot type into other apps. HID is
              unavailable in the web app: a browser page cannot
              create a trusted OS-level HID device; real HID typing
              needs the desktop app and its native helper (see the
              guide). Whichever driver is picked, keep-alive,
              code-only mode, invisible typing, long coding and
              auto-save all work the same. */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-400 mb-2">
              Keyboard driver
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Keyboard driver">
              {KEYBOARD_DRIVERS.filter(
                (option) => option.id !== "tauri" || inTauri
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setKeyboardDriver(option.id)}
                  aria-pressed={keyboardDriver === option.id}
                  className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    keyboardDriver === option.id
                      ? "border-purple-500 bg-purple-600/20"
                      : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                  }`}
                >
                  <span className={`block text-sm font-medium ${keyboardDriver === option.id ? "text-purple-200" : "text-zinc-200"}`}>
                    {option.label}
                    {option.id === "monaco" && (
                      <span className="ml-1.5 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300">
                        DEFAULT
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                    {option.desc}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 opacity-60">
              <span className="block text-sm font-medium text-zinc-300">
                {inTauri
                  ? "Desktop typing — focus the target app first"
                  : "HID — unavailable in web"}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">
                {inTauri
                  ? "The Desktop (Tauri) driver types OS-level into whatever window is focused — still synthetic, not a trusted HID device. Focus the app you want typed into before starting, and on macOS grant Accessibility permission. A browser page cannot create a trusted OS-level HID device."
                  : "A browser page cannot create a trusted OS-level HID device. Real OS-level typing needs the desktop app (Tauri shell + enigo) — pick the Desktop (Tauri) driver there. See the guide."}
              </span>
            </div>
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
