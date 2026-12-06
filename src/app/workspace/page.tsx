"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FolderTree,
  Code2,
  Activity,
  Terminal as TerminalIcon,
} from "lucide-react";
import { useCodingSession } from "@/hooks/useCodingSession";
import {
  INITIAL_FILES,
  buildDemoPlan,
  findFileByPath,
  mergeFilesForSave,
  upsertFileInTree,
} from "@/lib/demoAgent";
import { findLibrarySteps, isLastStepForRecipeId, listLibraryRecipes, pickNextLibraryTask } from "@/lib/libraryAgent";
import {
  loadActualTimes,
  recordActualTime,
  type ActualTimeMap,
} from "@/lib/actualTimes";
import {
  loadTaskHistory,
  recordTaskCompleted,
  resetTaskCycle,
} from "@/lib/taskHistory";
import {
  LocalDirHandle,
  isLocalFolderSyncSupported,
  pickLocalFolder,
  writeFileToLocalFolder,
} from "@/lib/localFolderSync";
import { VSCodeBridgeClient } from "@/lib/vscodeBridge";
import {
  ActivityEvent,
  AgentMode,
  AgentTask,
  CodingLength,
  FileNode,
  KeyboardDriverId,
  SessionConfig,
  TerminalLine,
  TypingDisplay,
  TypingSpeed,
} from "@/types/agent";
import { TopBar } from "@/components/ide/TopBar";
import { SessionConfigModal } from "@/components/ide/SessionConfigModal";
import {
  FileExplorer,
  createFileNode,
  createFolderNode,
  insertNode,
  renameNode,
  removeNode,
} from "@/components/ide/FileExplorer";
import {
  CodeEditorPanel,
  loadEditorSettings,
  saveEditorSettings,
  type CursorInfo,
  type EditorSettings,
  type TypingRunState,
} from "@/components/ide/CodeEditorPanel";
import {
  HUMAN_TYPING_PRESETS,
  applyHumanTypingEvent,
  planHumanTyping,
  type HumanTypingEvent,
  type HumanTypingMistake,
} from "@/lib/humanTyping";
import {
  buildKeyboardScriptForText,
  createKeyboardDriver,
  executeKeyboardScript,
  isKeyboardDriverId,
  type KeyboardDriver,
  type MonacoLikeEditor,
} from "@/lib/keyboardAutomation";
import {
  checkForAppUpdate,
  installAppUpdate,
  isTauriApp,
  onDesktopAction,
  tauriSetAlwaysOnTop,
  type AppUpdateInfo,
} from "@/lib/tauriBridge";
import {
  KEEP_ALIVE_INTERVAL_MS,
  KEEP_ALIVE_STALE_MS,
  SilentAudioFallback,
  WakeLockManager,
  clearTypingResume,
  loadTypingResume,
  saveTypingResume,
  sendKeepAlivePing,
  type KeepAliveState,
  type TypingResumeState,
} from "@/lib/keepAlive";
import {
  AntiIdleManager,
  type AntiIdlePath,
} from "@/lib/antiIdle";
import { RightPanel } from "@/components/ide/RightPanel";
import { ActivityBar, type ActivityView } from "@/components/ide/ActivityBar";
import {
  EditorTabs,
  loadPersistedTabs,
  savePersistedTabs,
} from "@/components/ide/EditorTabs";
import { Breadcrumbs } from "@/components/ide/Breadcrumbs";
import { SearchPanel, type SearchMatch } from "@/components/ide/SearchPanel";
import {
  SourceControlPanel,
  computeChangesFromTrees,
} from "@/components/ide/SourceControlPanel";
import { ExtensionsPanel } from "@/components/ide/ExtensionsPanel";
import {
  BottomPanel,
  BOTTOM_PANEL_HEIGHT_STORAGE_KEY,
  clampBottomPanelHeight,
  type BottomPanelTab,
} from "@/components/ide/BottomPanel";
import { MenuBar, type MenuActionId } from "@/components/ide/MenuBar";
import { StatusBar } from "@/components/ide/StatusBar";
import { SettingsPanel } from "@/components/ide/SettingsPanel";
import { RunDebugPanel } from "@/components/ide/RunDebugPanel";
import { disposeModel } from "@/lib/editorModels";
import type { OpenTab } from "@/types/ide";
import { FullScreenCodingMode } from "@/components/ide/FullScreenCodingMode";
import { LiveProgressBar } from "@/components/ide/LiveProgressBar";
import {
  CommandPalette,
  type IdeCommandActionId,
  type PaletteCommand,
} from "@/components/ide/CommandPalette";
import { ShortcutsHelp } from "@/components/ide/ShortcutsHelp";
import { FileSearch, type SearchableFile } from "@/components/ide/FileSearch";
import {
  SessionSummary,
  type SessionSummaryData,
} from "@/components/ide/SessionSummary";
import {
  estimateSecondsRemaining,
  type LiveProgress,
} from "@/lib/sessionProgress";

const DEFAULT_PREVIEW_HTML = `<!DOCTYPE html>
<html>
<head>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #07070b; color: #a1a1aa; display: flex; align-items: center; justify-content: center; height: 100vh; text-align: center; padding: 24px; box-sizing: border-box; }
  .box { max-width: 340px; border: 1px solid #27272a; background: #0b0c12; border-radius: 14px; padding: 24px; }
  h2 { color: #f4f4f5; font-size: 16px; margin: 0 0 8px; }
  p { font-size: 13px; margin: 0; line-height: 1.5; }
</style>
</head>
<body>
  <div class="box">
    <h2>Live Website Preview</h2>
    <p>Start an autonomous coding session to watch your application render here in real time.</p>
  </div>
</body>
</html>`;

function detectLanguage(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    html: "html",
    css: "css",
    json: "json",
    md: "markdown",
    yml: "yaml",
    yaml: "yaml",
    sh: "shell",
  };
  return map[ext] || "plaintext";
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Human typing used to be a fixed 1-char tick here (~180–220 ms per
 * character, with a couple of ad-hoc pauses). It now lives in
 * `src/lib/humanTyping.ts` (`planHumanTyping`): variable per-key
 * delays, bursts, longer pauses at line breaks / punctuation, and
 * occasional typo-then-Backspace corrections. The plan is built once
 * per file and consumed event by event below, so pausing / stopping
 * never loses the typist's place — and playing the whole plan always
 * produces exactly the intended text.
 */

export default function CodeBonaIDEPage() {
  const router = useRouter();
  const {
    status,
    config,
    remainingTotalSeconds,
    remainingWorkSeconds,
    remainingBreakSeconds,
    progressPercent,
    cycleCount,
    startSession,
    pauseSession,
    resumeSession,
    stopSession,
  } = useCodingSession();

  const [agentMode, setAgentMode] = useState<AgentMode>("demo");
  const [agentReason, setAgentReason] = useState<string | undefined>(undefined);
  const [typingSpeed, setTypingSpeed] = useState<TypingSpeed>("normal");
  // Human Mode is the default for Demo and Library sessions: the agent
  // types key by key, like a person, instead of pasting whole blocks.
  // It only simulates typing speed/rhythm inside this app's own
  // editor — it does not claim the agent is a human.
  const [humanModeEnabled, setHumanModeEnabled] = useState(true);
  const [stopAfterCurrentFile, setStopAfterCurrentFile] = useState(false);
  // Typing display: "invisible" (default) hides every human-typing
  // indicator in the code area — the "Human typing" pill, the live
  // WPM / current key, the "Typing:" status bar, and the typing
  // keyboard steps in the Activity feed. "visible" shows them all
  // again. This is display only: the agent still types key by key
  // underneath either way.
  const [typingDisplay, setTypingDisplay] =
    useState<TypingDisplay>("invisible");
  const typingDisplayRef = useRef<TypingDisplay>("invisible");
  // Code-only mode: while a session is coding, only code is on the
  // screen — no panels, headers, labels or status bar. On by default
  // during coding; Esc exits back to the normal workspace.
  const [codeOnlyMode, setCodeOnlyMode] = useState(true);
  const codeOnlyModeRef = useRef(true);
  // Keep-alive: heartbeat + wake lock + resume state while a
  // session runs, so a long file is never killed mid-typing by
  // the screen sleeping, the tab being hidden, a reload or a
  // network drop. On by default; see src/lib/keepAlive.ts for
  // the honest limits (no closed browser, no trial extension).
  const [keepAliveEnabled, setKeepAliveEnabled] = useState(true);
  const keepAliveEnabledRef = useRef(true);
  // Anti-idle: while a session runs, press F15 once a minute so
  // the keyboard does not register as idle (see antiIdle.ts).
  // On by default; persisted with the other session settings.
  // In the desktop app the press is a real OS-level key event
  // (enigo) and can reset an OS idle timer; in the browser it
  // is synthetic DOM events only and cannot.
  const [antiIdleEnabled, setAntiIdleEnabled] = useState(true);
  const antiIdleEnabledRef = useRef(true);
  // Human mistakes: while typing, occasionally make a realistic
  // slip and then fix it with real Backspace / retype, the way a
  // person does (see humanTyping.ts). On by default; persisted
  // with the other session settings.
  const [humanErrorsEnabled, setHumanErrorsEnabled] = useState(true);
  const humanErrorsEnabledRef = useRef(true);
  // Keyboard driver: how keystrokes reach the editor. "monaco"
  // (default) sends them through the editor itself; "synthetic"
  // dispatches real DOM KeyboardEvents to the editor element
  // (isTrusted: false — they cannot leave the page); "memory" is
  // in-memory only. Persisted with the other session settings and
  // applied when a session starts.
  const [keyboardDriver, setKeyboardDriver] =
    useState<KeyboardDriverId>("monaco");
  const keyboardDriverRef = useRef<KeyboardDriverId>("monaco");
  // Desktop shell (Tauri): set from an effect once mounted, so the
  // server render and the first client render agree (no hydration
  // mismatch). The tray menu and the always-on-top pin only exist
  // inside the desktop app.
  const [inTauri, setInTauri] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  // Desktop auto-update (Tauri only): set once, on mount, when the
  // GitHub Releases feed reports a newer signed version. Until a
  // release is published with a signed latest.json this stays null.
  const [appUpdate, setAppUpdate] = useState<AppUpdateInfo | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const alwaysOnTopRef = useRef(false);
  const [keepAliveState, setKeepAliveState] =
    useState<KeepAliveState>("off");
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<number | null>(null);
  // "Now" for the keep-alive "Xs ago" label. Starts at 0 (never
  // read during prerender — Date.now() in a useState initializer
  // breaks the production build) and is set from the ticker
  // effect below once a session is active.
  const [keepAliveNowMs, setKeepAliveNowMs] = useState(0);
  const wakeLockManagerRef = useRef<WakeLockManager | null>(null);
  const audioFallbackRef = useRef<SilentAudioFallback | null>(null);
  // Anti-idle pulse state, for the status bar indicator (normal
  // workspace only — never in code-only mode). Updated at most
  // once a minute, so the re-render cost is negligible.
  const antiIdleManagerRef = useRef<AntiIdleManager | null>(null);
  const [antiIdlePulseCount, setAntiIdlePulseCount] = useState(0);
  const [antiIdlePath, setAntiIdlePath] = useState<AntiIdlePath | null>(null);
  // The deliberate-mistake cycle currently open in the typing
  // loop, if any: the file transiently holds wrong content while
  // it is open, and the typed text must be rolled back to
  // `correctPrefixLength` before it is saved or recorded as a
  // resume point. Set when the loop applies a tagged event,
  // cleared when the correction is done (see completeMistakeCycle).
  const mistakeCycleRef = useRef<HumanTypingMistake | null>(null);
  // Completed mistake cycles in this session, exposed only
  // through window.__codebonaMistakes for the smoke test — no
  // visible UI is built on it, so invisible typing and
  // code-only mode are unaffected.
  const mistakeCyclesCompletedRef = useRef(0);
  // Resume offer: an interrupted typing run found in localStorage
  // (reload / tab close / network drop mid-file). Shown in the
  // normal workspace only — never in code-only mode, where no
  // words are on screen.
  const [resumeState, setResumeState] = useState<TypingResumeState | null>(
    null
  );
  // Coding length: how much code to type per task. Long is the
  // default — the full expanded file, several hundred lines. Short
  // is the original short recipe; Full adds the supporting files.
  // Applied when a session starts (and when the agent auto-selects
  // the next task); changing it mid-session does not rebuild the
  // plan already being typed.
  const [codingLength, setCodingLength] = useState<CodingLength>("long");
  const codingLengthRef = useRef<CodingLength>("long");
  // Typing-specific Activity feed entries (Backspace typo-fix,
  // Ctrl+S, "Human Mode on/off", "Typing paused/stopped") are only
  // logged when Typing display is Visible. In Invisible mode they
  // are dropped, so the feed only shows normal file/session events
  // (file created, session started/stopped, ...). Defined here with
  // setActivities directly — appendActivity is declared later, and
  // the pause/stop/toggle handlers below need this first.
  const appendTypingActivity = useCallback(
    (message: string, detail?: string) => {
      if (typingDisplayRef.current !== "visible") return;
      setActivities((prev) => [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          message,
          detail,
          type: "keyboard" as const,
          timestamp: nowTime(),
        },
        ...prev.slice(0, 49),
      ]);
    },
    []
  );
  // True once the persisted Human Mode settings have been loaded from
  // localStorage (see below) — the persist effect must not run before
  // that, or it would overwrite the stored values with the defaults.
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [typingRunState, setTypingRunState] =
    useState<TypingRunState>("idle");
  const [lastKeyboardAction, setLastKeyboardAction] = useState<string | null>(
    null
  );
  const [isEditorFocused, setIsEditorFocused] = useState(false);
  const [showTerminal, setShowTerminal] = useState(true);
  const [terminalHeight, setTerminalHeight] = useState(140);
  const [showPanels, setShowPanels] = useState(true);
  const [isCodingModeOpen, setIsCodingModeOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  // Epoch ms of the last successful auto-save (shown next to "Saved"
  // in the TopBar so it is clear the workspace really was saved, and when).
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  // Productivity overlays (normal workspace only — never rendered
  // in code-only mode): command palette, shortcuts sheet, file
  // search, and the session summary shown when a session ends.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [fileSearchOpen, setFileSearchOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryData, setSummaryData] = useState<SessionSummaryData | null>(
    null
  );
  // Session productivity stats: what this session actually
  // produced. Reset on start, counted as files finish typing.
  const [sessionStats, setSessionStats] = useState({
    filesDone: 0,
    charsTyped: 0,
    startedAt: 0,
  });
  const sessionStatsRef = useRef(sessionStats);
  useEffect(() => {
    sessionStatsRef.current = sessionStats;
  }, [sessionStats]);
  const [localFolderName, setLocalFolderName] = useState<string | null>(null);
  const localDirHandleRef = useRef<LocalDirHandle | null>(null);
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const bridgeRef = useRef<VSCodeBridgeClient | null>(null);
  const [uploadJob, setUploadJob] = useState<{
    filePath: string;
    language: string;
    content: string;
  } | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [files, setFiles] = useState<FileNode[]>(INITIAL_FILES);
  const [selectedPath, setSelectedPath] = useState<string>(
    "src/components/App.tsx"
  );
  const [aiEditingPath, setAiEditingPath] = useState<string | null>(null);

  // ---- VS Code IDE integration state (Agent 5) -------------------
  // Open editor tabs. `selectedPath` stays the active-file source of
  // truth; openTabs is kept in sync with it (see the sync effect
  // below) so the typing engine, quick open and search can select
  // files by setting selectedPath alone.
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([
    { path: "src/components/App.tsx", language: "typescript" },
  ]);
  // Paths with unsaved MANUAL edits only — AI typing never marks a
  // tab dirty (it autosaves continuously); cleared when a save
  // succeeds (see the saveStatus effect below).
  const [dirtyPaths, setDirtyPaths] = useState<string[]>([]);
  // Sidebar view. 'run-debug' shows the Run & Debug panel (real
  // run/check actions); 'settings' shows editor settings;
  // 'accounts' is routed away (admin -> /admin, otherwise /login)
  // and never shows a sidebar panel.
  const [activeView, setActiveView] = useState<ActivityView>("explorer");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<BottomPanelTab>("terminal");
  const [outputLines, setOutputLines] = useState<TerminalLine[]>([]);
  const [debugLines, setDebugLines] = useState<TerminalLine[]>([]);
  // Problems: intentionally no state — no Monaco-markers source is
  // wired, so BottomPanel gets [] and honestly shows "No problems
  // detected" instead of a fabricated count.
  const [commandBusy, setCommandBusy] = useState(false);
  const commandBusyRef = useRef(false);
  const [editorSettings, setEditorSettings] =
    useState<EditorSettings>(() => loadEditorSettings());
  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
  const [recentFiles, setRecentFiles] = useState<string[]>([]);
  const [baselineFiles, setBaselineFiles] = useState<FileNode[] | null>(
    null
  );
  const [editorMounted, setEditorMounted] = useState(false);
  // Ref mirrors for the once-registered global key handler and for
  // tab-close handlers, which must read current values.
  const openTabsRef = useRef<OpenTab[]>([
    { path: "src/components/App.tsx", language: "typescript" },
  ]);
  const selectedPathRef = useRef(selectedPath);
  const sidebarOpenRef = useRef(true);
  useEffect(() => {
    openTabsRef.current = openTabs;
    selectedPathRef.current = selectedPath;
    sidebarOpenRef.current = sidebarOpen;
  });
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [currentTaskTitle, setCurrentTaskTitle] = useState<string | null>(null);
  // Mirror of `tasks` for the summary opener, which runs from
  // effects/handlers whose closures would otherwise be stale.
  const tasksRef = useRef<AgentTask[]>([]);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);
  // Build and show the end-of-session summary from the stats
  // collected while typing. A session that produced nothing shows
  // no summary — there is nothing to summarise.
  const openSessionSummary = useCallback(() => {
    const stats = sessionStatsRef.current;
    if (stats.filesDone === 0 && stats.charsTyped === 0) return;
    const completed = tasksRef.current.filter(
      (t) => t.status === "completed"
    );
    setSummaryData({
      filesDone: stats.filesDone,
      charsTyped: stats.charsTyped,
      tasksDone: completed.length,
      elapsedSeconds: stats.startedAt
        ? Math.max(0, Math.floor((Date.now() - stats.startedAt) / 1000))
        : 0,
      taskTitle: completed[completed.length - 1]?.title ?? null,
    });
    setSummaryOpen(true);
  }, []);
  // Persistent task history (server-side, see src/lib/taskHistory.ts):
  // which library tasks the agent has already done, and which cycle
  // we are on. The agent never picks a done task until every task
  // has been done once, then a new cycle starts.
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>([]);
  const [taskCycle, setTaskCycle] = useState(1);
  const completedTaskIdsRef = useRef<string[]>([]);
  const taskCycleRef = useRef(1);
  useEffect(() => {
    taskCycleRef.current = taskCycle;
  }, [taskCycle]);
  const recordCompletedTask = useCallback((recipeId: string) => {
    if (completedTaskIdsRef.current.includes(recipeId)) return;
    completedTaskIdsRef.current = [
      ...completedTaskIdsRef.current,
      recipeId,
    ];
    setCompletedTaskIds(completedTaskIdsRef.current);
    // Fire-and-forget: the local state above is already updated, and
    // the server call only persists it (falling back to localStorage
    // when signed out).
    void recordTaskCompleted(recipeId).then((data) => {
      completedTaskIdsRef.current = data.completedIds;
      setCompletedTaskIds(data.completedIds);
      setTaskCycle(data.cycle);
    });
  }, []);
  const libraryTasks = useMemo(
    () =>
      listLibraryRecipes().map((r) => ({
        ...r,
        done: completedTaskIds.includes(r.id),
      })),
    [completedTaskIds]
  );
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([
    {
      id: "init-1",
      text: "CodeBona AI Workspace initialized.",
      type: "info",
      timestamp: "--:--:--",
    },
    {
      id: "init-2",
      text: 'Click "Start Coding" to configure your task and session timer.',
      type: "stdout",
      timestamp: "--:--:--",
    },
  ]);
  const [previewHtml, setPreviewHtml] = useState<string>(DEFAULT_PREVIEW_HTML);
  const [mobileTab, setMobileTab] = useState<
    "explorer" | "editor" | "activity" | "terminal"
  >("editor");

  // Demo step execution state
  const stepIndexRef = useRef(0);
  const charIndexRef = useRef(0);
  const planRef = useRef(buildDemoPlan(config.task));
  const liveInFlightRef = useRef(false);
  const typingSpeedRef = useRef<TypingSpeed>(typingSpeed);
  useEffect(() => {
    typingSpeedRef.current = typingSpeed;
  }, [typingSpeed]);

  // Human typing state. The typing plan for the current file is built
  // once (see planHumanTyping) and consumed event by event, so
  // Pause / Stop never lose the typist's place.
  const humanModeRef = useRef(humanModeEnabled);
  useEffect(() => {
    humanModeRef.current = humanModeEnabled;
  }, [humanModeEnabled]);
  const typingPausedRef = useRef(false);
  // The user paused typing themselves (Pause button / shortcut),
  // as opposed to a work/rest break pausing it (breakPausedRef).
  // The break handler must not clear a deliberate user pause.
  const userPausedRef = useRef(false);
  // A work/rest break paused typing at the current event boundary.
  // The plan and index are preserved, so typing resumes exactly
  // where it left off when the break ends — the break never kills
  // a file mid-typing and never loses a character.
  const breakPausedRef = useRef(false);
  // Throttle for the typing resume state: saved at most every 2s
  // during typing (plus on pause/stop and on unload), never per
  // keystroke.
  const lastResumeSaveAtRef = useRef(0);
  const typingStopRef = useRef(false);
  const typingAbortControllerRef = useRef<AbortController | null>(null);
  const typingPlanRef = useRef<HumanTypingEvent[] | null>(null);
  const typingPlanStepIdRef = useRef<string | null>(null);
  const typingEventIndexRef = useRef(0);
  const typedSoFarRef = useRef("");
  // Wall-clock start of the file currently being typed, for the
  // measured per-file time ("Took …" in the Task Library). Set
  // when a fresh typing plan is built for a step; null when the
  // step was resumed after a reload — the first part of its
  // typing happened in an earlier session, so a partial
  // measurement would understate it and no actual is recorded.
  const stepStartedAtRef = useRef<number | null>(null);
  // Measured per-file typing times, loaded from localStorage.
  // Loaded in a microtask (not synchronously in the effect body)
  // to match the file's setState-in-effect lint rule.
  const [actualTimes, setActualTimes] = useState<ActualTimeMap>({});
  useEffect(() => {
    queueMicrotask(() => setActualTimes(loadActualTimes()));
  }, []);
  const editorRef = useRef<MonacoLikeEditor | null>(null);
  const keyboardDriverInstanceRef = useRef<KeyboardDriver | null>(null);
  // What the current instance was built for, so getKeyboardDriver()
  // rebuilds it when the setting changes or the editor remounts
  // instead of typing through a stale driver.
  const keyboardDriverInstanceIdRef = useRef<KeyboardDriverId | null>(null);
  const keyboardDriverInstanceEditorRef = useRef<MonacoLikeEditor | null>(null);

  const getKeyboardDriver = () => {
    if (
      !keyboardDriverInstanceRef.current ||
      keyboardDriverInstanceIdRef.current !== keyboardDriverRef.current ||
      keyboardDriverInstanceEditorRef.current !== editorRef.current
    ) {
      keyboardDriverInstanceRef.current = createKeyboardDriver(
        keyboardDriverRef.current,
        editorRef.current
      );
      keyboardDriverInstanceIdRef.current = keyboardDriverRef.current;
      keyboardDriverInstanceEditorRef.current = editorRef.current;
    }
    return keyboardDriverInstanceRef.current;
  };

  // Mirror of stopAfterCurrentFile for the typing loop, which only
  // restarts when `status` changes (see sessionSnapshotRef below).
  const stopAfterCurrentFileRef = useRef(false);

  // ---- Workspace auto-save -------------------------------------------
  // The old save was a 1200 ms debounce on every state change, so
  // during continuous typing the timer was reset on every keystroke
  // and never fired — and Stop set status to "idle", which skipped
  // the save entirely. The new save has three triggers:
  //  * a trailing save: 1.2 s after the last change, and
  //  * a max-interval save: at most 10 s between saves while typing
  //    continuously (checked by a 500 ms interval while working), and
  //  * an explicit flush on stop / pause / file completion (below),
  //    so a stopped or finished run always leaves the server-side
  //    state up to date. It never fires per keystroke.
  const workspaceSnapshotRef = useRef({
    files,
    tasks,
    activities,
    previewHtml,
    task: config.task,
  });
  useEffect(() => {
    workspaceSnapshotRef.current = {
      files,
      tasks,
      activities,
      previewHtml,
      task: config.task,
    };
  }, [files, tasks, activities, previewHtml, config.task]);
  const lastSaveAtRef = useRef(0);
  const lastChangeAtRef = useRef(0);
  const saveDirtyRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);
  // Files tree of the last successfully saved POST (or the state as
  // loaded from the server). The save guard merges every outgoing
  // save against it, so a stale snapshot can never overwrite a newer
  // file version that is already on the server. See mergeFilesForSave.
  const lastSavedFilesRef = useRef<FileNode[] | null>(null);
  const saveWorkspaceNow = useCallback(
    async (overrides?: {
      files?: FileNode[];
      tasks?: AgentTask[];
      activities?: ActivityEvent[];
      previewHtml?: string;
      task?: string;
    }) => {
      // Loop (not recursion — a self-referencing useCallback breaks
      // React Compiler memoization): if a save was requested while
      // one was in flight, run one more save with the latest
      // snapshot once the in-flight one finishes.
      let pending = overrides;
      for (;;) {
        if (saveInFlightRef.current) {
          saveQueuedRef.current = true;
          return;
        }
        saveInFlightRef.current = true;
        setSaveStatus("saving");
        const snap = workspaceSnapshotRef.current;
        // A mistake cycle open in the typing loop means the file
        // being typed transiently holds wrong content (see
        // humanTyping.ts). Never persist it: roll that one file
        // back to the last correct prefix for this save. The live
        // editor still shows the slip until the correction lands;
        // the next save after the cycle closes persists the
        // corrected text. Only when the save is built from the
        // live snapshot — an explicit `files` override (e.g. a
        // finished upload retype) is already exact and is left
        // alone.
        let filesForSave = pending?.files ?? snap.files;
        if (mistakeCycleRef.current && !pending?.files) {
          const step = planRef.current.steps[stepIndexRef.current];
          if (step?.filePath) {
            filesForSave = upsertFileInTree(
              filesForSave,
              step.filePath,
              typedSoFarRef.current.slice(
                0,
                mistakeCycleRef.current.correctPrefixLength
              ),
              step.language ?? "typescript"
            );
          }
        }
        // Save guard: never let a stale snapshot overwrite a newer
        // file version already saved. The body may be built from a
        // pre-render snapshot (flushSaveSoon fires in the same tick
        // as the setFiles that triggered it) or from
        // sessionSnapshotRef (file-completion trailing saves), so any
        // file whose saved revision is higher wins the merge.
        const filesToSave = mergeFilesForSave(
          filesForSave,
          lastSavedFilesRef.current ?? []
        );
        const body = {
          task: pending?.task ?? snap.task,
          files: filesToSave,
          tasks: pending?.tasks ?? snap.tasks,
          activities: (pending?.activities ?? snap.activities).slice(0, 30),
          previewHtml: pending?.previewHtml ?? snap.previewHtml,
        };
        try {
          const res = await fetch("/api/agent/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (res.ok) {
            setSaveStatus("saved");
            setLastSavedAt(Date.now());
            lastSaveAtRef.current = Date.now();
            saveDirtyRef.current = false;
            lastSavedFilesRef.current = filesToSave;
          }
        } catch {
          // Keep the dirty flag so the interval below retries.
        } finally {
          saveInFlightRef.current = false;
        }
        if (!saveQueuedRef.current) return;
        saveQueuedRef.current = false;
        pending = undefined;
      }
    },
    []
  );
  // Mark the workspace dirty whenever its contents change.
  useEffect(() => {
    saveDirtyRef.current = true;
    lastChangeAtRef.current = Date.now();
  }, [files, tasks, activities, previewHtml]);
  // Trailing + max-interval saver: runs while a session is active
  // (working / break / paused), never while idle.
  useEffect(() => {
    if (status === "idle") return;
    const id = setInterval(() => {
      if (!saveDirtyRef.current) return;
      const now = Date.now();
      const quietForMs = now - lastChangeAtRef.current;
      const sinceSaveMs = now - lastSaveAtRef.current;
      if (quietForMs >= 1200 || sinceSaveMs >= 10000) {
        void saveWorkspaceNow();
      }
    }, 500);
    return () => clearInterval(id);
  }, [status, saveWorkspaceNow]);

  // ---- Coding activity keep-alive: resume state --------------------
  // The typing resume state (src/lib/keepAlive.ts) is what lets a
  // reload / tab close / network drop pick up exactly where typing
  // stopped: which file and task, and how many characters were
  // already typed. The full file content is NOT stored — on resume
  // it is regenerated from the library recipe and the saved text
  // must be a prefix of it, otherwise the file is retyped from
  // scratch. Saved throttled during typing, on pause, and on
  // unload; cleared on a deliberate stop, on stop-after-file, and
  // when the session timer completes (those are finished sessions,
  // not interruptions).
  const sessionStatusRef = useRef(status);
  useEffect(() => {
    sessionStatusRef.current = status;
  }, [status]);
  const persistTypingResume = useCallback(() => {
    const steps = planRef.current.steps;
    const step = steps[stepIndexRef.current];
    if (!step || !step.filePath || !step.code) return;
    // While a mistake cycle is open the typed text holds the wrong
    // token: record the last correct prefix instead, so a resume
    // after a reload continues from correct text (the saved file
    // holds the same prefix — see the rollback in
    // saveWorkspaceNow).
    const effectiveTypedLength = mistakeCycleRef.current
      ? Math.min(
          typedSoFarRef.current.length,
          mistakeCycleRef.current.correctPrefixLength
        )
      : typedSoFarRef.current.length;
    if (effectiveTypedLength === 0) return;
    saveTypingResume({
      version: 1,
      task: config.task,
      filePath: step.filePath,
      language: step.language ?? "typescript",
      recipeId: step.recipeId ?? step.id,
      stepId: step.id,
      typedLength: effectiveTypedLength,
      codingLength: codingLengthRef.current,
      codeOnlyMode: codeOnlyModeRef.current,
      totalDurationMinutes: config.totalDurationMinutes,
      workIntervalMinutes: config.workIntervalMinutes,
      restIntervalMinutes: config.restIntervalMinutes,
      sessionStatus:
        sessionStatusRef.current === "paused" ? "paused" : "working",
      savedAt: Date.now(),
    });
  }, [config]);
  const persistTypingResumeThrottled = useCallback(() => {
    const now = Date.now();
    if (now - lastResumeSaveAtRef.current < 2000) return;
    lastResumeSaveAtRef.current = now;
    persistTypingResume();
  }, [persistTypingResume]);
  // Ref mirror: the typing loop intentionally only restarts when
  // `status` changes (adding this as an effect dep would restart
  // typing whenever the session config changes).
  const persistTypingResumeThrottledRef = useRef(persistTypingResumeThrottled);
  useEffect(() => {
    persistTypingResumeThrottledRef.current = persistTypingResumeThrottled;
  }, [persistTypingResumeThrottled]);

  // Mark the open mistake cycle complete: count it (exposed only
  // through window.__codebonaMistakes for the smoke test — no
  // visible UI, so invisible typing and code-only mode are
  // unaffected) and log one summary line through the same
  // channel as the typo fix (hidden while invisible typing is
  // on). The wrong content is already gone from the typed text
  // by the time this runs — for identifier / duplicated-word
  // cycles the first untagged retype event closes the cycle; a
  // missing-closer cycle closes when the closer itself is typed.
  const completeMistakeCycle = useCallback(
    (filePath: string | undefined) => {
      const cycle = mistakeCycleRef.current;
      if (!cycle) return;
      mistakeCycleRef.current = null;
      mistakeCyclesCompletedRef.current += 1;
      if (typeof window !== "undefined") {
        (
          window as unknown as {
            __codebonaMistakes?: {
              completed: number;
              lastKind: string;
              lastAt: number;
            };
          }
        ).__codebonaMistakes = {
          completed: mistakeCyclesCompletedRef.current,
          lastKind: cycle.kind,
          lastAt: Date.now(),
        };
      }
      const label =
        cycle.kind === "transposed-identifier"
          ? "transposed identifier"
          : cycle.kind === "wrong-identifier"
            ? "mistyped identifier"
            : cycle.kind === "missing-closer"
              ? "missing closer added late"
              : "duplicated word removed";
      appendTypingActivity(`Fixed a slip — ${label}`, filePath);
    },
    [appendTypingActivity]
  );

  // Roll an open mistake cycle back in the live file tree (and in
  // the loop's typed text) to the last correct prefix. Used when
  // a session ends mid-cycle — a deliberate stop, or the timer
  // completing — so the editor never shows a slip as the finished
  // result. The disk save for the same moment is handled by the
  // rollback inside saveWorkspaceNow; this only fixes what the
  // user sees. A pause does NOT roll back: the cycle finishes
  // when typing resumes.
  const rollbackOpenMistakeCycle = useCallback(() => {
    const cycle = mistakeCycleRef.current;
    if (!cycle) return;
    const step = planRef.current.steps[stepIndexRef.current];
    const rolledBack = typedSoFarRef.current.slice(
      0,
      cycle.correctPrefixLength
    );
    typedSoFarRef.current = rolledBack;
    mistakeCycleRef.current = null;
    if (step?.filePath) {
      // Capture into locals: narrowing on `step.filePath` does
      // not survive into the setFiles updater closure.
      const filePath = step.filePath;
      const language = step.language ?? "typescript";
      setFiles((prev) =>
        upsertFileInTree(prev, filePath, rolledBack, language)
      );
    }
  }, []);
  // Reload / tab close mid-typing: the resume state above is
  // written synchronously (localStorage), and the workspace state
  // is sent with sendBeacon as a best effort — fetch() would not
  // reliably finish during unload.
  useEffect(() => {
    const handlePageHide = () => {
      if (
        sessionStatusRef.current === "working" ||
        sessionStatusRef.current === "paused" ||
        sessionStatusRef.current === "break"
      ) {
        persistTypingResume();
        try {
          const snap = workspaceSnapshotRef.current;
          navigator.sendBeacon(
            "/api/agent/workspace",
            new Blob(
              [
                JSON.stringify({
                  task: snap.task,
                  files: snap.files,
                  tasks: snap.tasks,
                  activities: snap.activities.slice(0, 30),
                  previewHtml: snap.previewHtml,
                }),
              ],
              { type: "application/json" }
            )
          );
        } catch {
          // Best effort only — the localStorage resume state is
          // the reliable record.
        }
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
    };
  }, [persistTypingResume]);
  // Load any interrupted-run resume state on mount, for the
  // resume banner in the normal workspace (never in code-only).
  // Deferred to a microtask so the effect only schedules the
  // update instead of setting state synchronously during render.
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const found = loadTypingResume();
      if (found) setResumeState(found);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- Persisted Human Mode settings ----------------------------------
  // When a session ends (stopped, or the timer completes), bring the
  // side panels back: they are hidden while coding, and the idle
  // header has no Panels toggle, so without this the file explorer
  // and the Task Library would stay hidden after a session with no
  // way to bring them back from the top bar.
  useEffect(() => {
    if (status !== "idle" && status !== "completed") return;
    // Deferred to a microtask so the effect only schedules the
    // update instead of setting state synchronously during render.
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setShowPanels(true);
    });
    return () => {
      cancelled = true;
    };
  }, [status]);
  // Code-only mode ends automatically when the session ends
  // (stopped / completed / idle): the normal workspace comes back
  // on its own, so files, tasks and results are visible again.
  // Paused sessions keep it — Esc exits it while paused.
  useEffect(() => {
    if (status !== "idle" && status !== "completed") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setIsCodingModeOpen(false);
    });
    return () => {
      cancelled = true;
    };
  }, [status]);
  // (activities, tasks) only reach the snapshot ref after a render,
  // so a save fired in the same tick as the final activity would
  // otherwise persist the state from just before it. The delayed
  // save picks up the final entries; both are cheap and idempotent.
  const flushSaveSoon = useCallback(() => {
    void saveWorkspaceNow();
    window.setTimeout(() => void saveWorkspaceNow(), 300);
  }, [saveWorkspaceNow]);
  // Human Mode, typing speed and stop-after-current-file are stored in
  // localStorage, restored on load, and (via the bridge effect below)
  // synced to VS Code whenever they change.
  useEffect(() => {
    // Deferred to a microtask so the effect only schedules the
    // restore instead of setting state synchronously during render.
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(
          "codebona:human-mode-settings-v1"
        );
        if (raw) {
          const parsed = JSON.parse(raw) as {
            humanModeEnabled?: unknown;
            typingSpeed?: unknown;
            stopAfterCurrentFile?: unknown;
            typingDisplay?: unknown;
            codingLength?: unknown;
            codeOnlyMode?: unknown;
            keepAliveEnabled?: unknown;
            antiIdleEnabled?: unknown;
            humanErrorsEnabled?: unknown;
            keyboardDriver?: unknown;
          };
          if (typeof parsed.humanModeEnabled === "boolean") {
            setHumanModeEnabled(parsed.humanModeEnabled);
            humanModeRef.current = parsed.humanModeEnabled;
          }
          if (
            parsed.typingSpeed === "slow" ||
            parsed.typingSpeed === "normal" ||
            parsed.typingSpeed === "fast"
          ) {
            setTypingSpeed(parsed.typingSpeed);
            typingSpeedRef.current = parsed.typingSpeed;
          }
          if (typeof parsed.stopAfterCurrentFile === "boolean") {
            setStopAfterCurrentFile(parsed.stopAfterCurrentFile);
            stopAfterCurrentFileRef.current = parsed.stopAfterCurrentFile;
          }
          if (
            parsed.typingDisplay === "invisible" ||
            parsed.typingDisplay === "visible"
          ) {
            setTypingDisplay(parsed.typingDisplay);
            typingDisplayRef.current = parsed.typingDisplay;
          }
          if (
            parsed.codingLength === "short" ||
            parsed.codingLength === "long" ||
            parsed.codingLength === "full"
          ) {
            setCodingLength(parsed.codingLength);
            codingLengthRef.current = parsed.codingLength;
          }
          if (typeof parsed.codeOnlyMode === "boolean") {
            setCodeOnlyMode(parsed.codeOnlyMode);
            codeOnlyModeRef.current = parsed.codeOnlyMode;
          }
          if (typeof parsed.keepAliveEnabled === "boolean") {
            setKeepAliveEnabled(parsed.keepAliveEnabled);
            keepAliveEnabledRef.current = parsed.keepAliveEnabled;
          }
          if (typeof parsed.antiIdleEnabled === "boolean") {
            setAntiIdleEnabled(parsed.antiIdleEnabled);
            antiIdleEnabledRef.current = parsed.antiIdleEnabled;
          }
          if (typeof parsed.humanErrorsEnabled === "boolean") {
            setHumanErrorsEnabled(parsed.humanErrorsEnabled);
            humanErrorsEnabledRef.current = parsed.humanErrorsEnabled;
          }
          if (isKeyboardDriverId(parsed.keyboardDriver)) {
            setKeyboardDriver(parsed.keyboardDriver);
            keyboardDriverRef.current = parsed.keyboardDriver;
          }
        }
      } catch {
        // Corrupt stored settings: keep the defaults.
      }
      setSettingsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      window.localStorage.setItem(
        "codebona:human-mode-settings-v1",
        JSON.stringify({ humanModeEnabled, typingSpeed, stopAfterCurrentFile, typingDisplay, codingLength, codeOnlyMode, keepAliveEnabled, antiIdleEnabled, humanErrorsEnabled, keyboardDriver })
      );
    } catch {
      // Storage unavailable (private mode, etc.): settings just
      // don't persist for this browser.
    }
  }, [settingsLoaded, humanModeEnabled, typingSpeed, stopAfterCurrentFile, typingDisplay, codingLength, codeOnlyMode, keepAliveEnabled, antiIdleEnabled, humanErrorsEnabled, keyboardDriver]);

  const handlePauseTyping = () => {
    typingPausedRef.current = true;
    userPausedRef.current = true;
    setTypingRunState("paused");
    bridgeRef.current?.sendPause();
    // Save the resume state now: a reload while paused must offer
    // to continue from exactly here.
    persistTypingResume();
    appendTypingActivity("Typing paused", "Human Mode — Resume typing to continue");
  };

  const handleResumeTyping = () => {
    typingPausedRef.current = false;
    userPausedRef.current = false;
    typingStopRef.current = false;
    setTypingRunState("typing");
    bridgeRef.current?.sendResume();
  };

  const handleStopTyping = () => {
    // Abort the current typing run, keep the partial text that is
    // already typed, and pause the session so typing does not
    // immediately restart. Resuming the session continues the same
    // file from the same place (the plan and index are preserved).
    typingAbortControllerRef.current?.abort();
    typingStopRef.current = true;
    typingPausedRef.current = false;
    userPausedRef.current = false;
    setTypingRunState("idle");
    setAiEditingPath(null);
    bridgeRef.current?.sendStop();
    // Save the resume state: stopping typing is a pause, not a
    // finished session — a reload must be able to resume it.
    persistTypingResume();
    // Trailing save: Stop used to set the session idle, which skipped
    // the debounced save entirely. Flush now (and once more after
    // the final activity lands) so the server-side saved state
    // includes the partial text typed so far.
    flushSaveSoon();
    appendTerminal("Typing stopped — partial file kept.", "info");
    appendTypingActivity("Typing stopped", "Partial file kept — resume the session to continue");
    pauseSession();
  };

  const handleToggleStopAfterCurrentFile = (enabled: boolean) => {
    setStopAfterCurrentFile(enabled);
    stopAfterCurrentFileRef.current = enabled;
    appendTypingActivity(
      enabled
        ? "Will stop after the current file"
        : "Stop after current file off — will keep going to the next task",
      enabled
        ? "The session stops cleanly (and saves) when this file completes"
        : "Auto-selects the next task, as before"
    );
  };

  const handleToggleTypingDisplay = (display: TypingDisplay) => {
    // Display only: the typing behaviour underneath never changes.
    // No feed entry — the toggle itself shows the state, and in
    // Invisible mode a feed entry announcing the setting would
    // itself be a typing indicator.
    setTypingDisplay(display);
    typingDisplayRef.current = display;
    const preset = HUMAN_TYPING_PRESETS[typingSpeedRef.current];
    bridgeRef.current?.sendHumanSettings({
      enabled: humanModeRef.current,
      wpm: preset.wpm,
      typoRate: preset.typoRate,
      typingDisplay: display,
    });
  };

  const handleToggleHumanMode = (enabled: boolean) => {
    setHumanModeEnabled(enabled);
    humanModeRef.current = enabled;
    const preset = HUMAN_TYPING_PRESETS[typingSpeedRef.current];
    bridgeRef.current?.sendHumanSettings({
      enabled,
      wpm: preset.wpm,
      typoRate: preset.typoRate,
      typingDisplay: typingDisplayRef.current,
    });
    appendTypingActivity(
      enabled
        ? "Human Mode on — typing like a person"
        : "Human Mode off — code will be applied instantly",
      enabled
        ? `~${preset.wpm} WPM, variable delays, typo + correction`
        : "Instant apply"
    );
  };

  // Share Human Mode settings with the VS Code bridge whenever they change.
  useEffect(() => {
    if (!bridgeConnected) return;
    const preset = HUMAN_TYPING_PRESETS[typingSpeed];
    bridgeRef.current?.sendHumanSettings({
      enabled: humanModeEnabled,
      wpm: preset.wpm,
      typoRate: preset.typoRate,
      typingDisplay,
    });
    bridgeRef.current?.sendSetSpeed(preset.wpm);
  }, [bridgeConnected, humanModeEnabled, typingSpeed, typingDisplay]);

  // ---- Coding activity keep-alive ----------------------------------
  // Heartbeat: every 30s while a session is active (and immediately
  // when the tab becomes visible again), POST /api/agent/keep-alive
  // records last-activity server-side and checks access. Cheap —
  // one tiny JSON write, no file content, never per keystroke. If
  // the server says access has ended (trial / subscription over,
  // suspended), the session stops cleanly: keep-alive never
  // extends access. A failed heartbeat marks the chip
  // "Reconnecting…" and retries on the next interval; the typed
  // code is still saved locally and resumes afterwards.
  const sessionActive =
    status === "working" || status === "break" || status === "paused";
  const heartbeatRef = useRef({
    task: config.task,
    filePath: selectedPath,
    status,
  });
  useEffect(() => {
    heartbeatRef.current = {
      task: config.task,
      filePath: selectedPath,
      status,
    };
  }, [config.task, selectedPath, status]);
  useEffect(() => {
    if (!sessionActive || !keepAliveEnabled) {
      // Deferred to a microtask so the effect only schedules the
      // update instead of setting state synchronously during render.
      let cancelledOff = false;
      queueMicrotask(() => {
        if (!cancelledOff) setKeepAliveState("off");
      });
      return () => {
        cancelledOff = true;
      };
    }
    let cancelled = false;
    let staleTimer: ReturnType<typeof setTimeout> | null = null;
    const ping = async () => {
      try {
        const result = await sendKeepAlivePing({
          status: heartbeatRef.current.status,
          task: heartbeatRef.current.task,
          filePath: heartbeatRef.current.filePath,
        });
        if (cancelled) return;
        if (result.accessEnded) {
          // Access ended mid-session: stop cleanly, keep the typed
          // code (the resume state stays, so renewing access and
          // resuming picks up where it stopped).
          setKeepAliveState("off");
          appendTerminal(
            "Access ended (trial / subscription) — session stopped. Your typed code is saved; resume after renewing.",
            "stderr"
          );
          appendActivity(
            "Session stopped — access ended",
            "system",
            "Trial or subscription expired; keep-alive does not extend access"
          );
          flushSaveSoon();
          stopSessionRef.current();
          return;
        }
        setLastHeartbeatAt(Date.now());
        setKeepAliveState("alive");
        if (staleTimer) clearTimeout(staleTimer);
        staleTimer = setTimeout(() => {
          if (!cancelled) setKeepAliveState("stale");
        }, KEEP_ALIVE_STALE_MS);
      } catch {
        if (!cancelled) setKeepAliveState("reconnecting");
      }
    };
    void ping();
    const id = setInterval(() => void ping(), KEEP_ALIVE_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void ping();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(id);
      if (staleTimer) clearTimeout(staleTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Deliberately not depending on `status` per-tick values: the
    // heartbeat reads them from heartbeatRef so the interval is
    // never torn down and rebuilt by unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionActive, keepAliveEnabled]);
  // "Xs ago" ticker for the keep-alive chip: refresh every 5s
  // while a session is active, so the age never goes stale on screen.
  useEffect(() => {
    if (!sessionActive) return;
    // Deferred to a microtask so the effect only schedules the
    // update instead of setting state synchronously during render.
    queueMicrotask(() => setKeepAliveNowMs(Date.now()));
    const id = setInterval(() => setKeepAliveNowMs(Date.now()), 5000);
    return () => clearInterval(id);
  }, [sessionActive]);
  // Screen Wake Lock, owned by the page for the whole session —
  // not only while the code-only fullscreen view is open (the
  // fullscreen component used to hold its own lock; that is now
  // removed so the lock is held exactly once). Re-acquired when
  // the tab becomes visible again, because browsers release the
  // lock when a tab is hidden. If the API is missing or denied,
  // a silent-audio fallback is tried (see src/lib/keepAlive.ts —
  // honestly a weak fallback) and the session carries on: the
  // resume state is the real safety net.
  useEffect(() => {
    if (!sessionActive || !keepAliveEnabled) return;
    if (!wakeLockManagerRef.current) {
      wakeLockManagerRef.current = new WakeLockManager();
    }
    if (!audioFallbackRef.current) {
      audioFallbackRef.current = new SilentAudioFallback();
    }
    const manager = wakeLockManagerRef.current;
    const fallback = audioFallbackRef.current;
    let fallbackOn = false;
    let announced = false;
    const ensure = async () => {
      const held = await manager.request();
      if (!held && !fallbackOn) {
        fallbackOn = fallback.start();
        if (!announced) {
          announced = true;
          appendTerminal(
            fallbackOn
              ? "Screen Wake Lock is unavailable in this browser — using the silent-audio fallback (weak: the screen may still sleep). Your progress is still saved and resumable."
              : "Screen Wake Lock is unavailable in this browser — your progress is still saved and resumable after a reload.",
            "info"
          );
        }
      }
    };
    void ensure();
    const onVisible = () => {
      if (document.visibilityState === "visible") void ensure();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void manager.release();
      if (fallbackOn) fallback.stop();
    };
  }, [sessionActive, keepAliveEnabled]);

  // ---- Anti-idle keyboard signal ---------------------------------
  // While a session is active AND not paused by the user, press
  // F15 once a minute (see src/lib/antiIdle.ts) so the keyboard
  // does not register as idle during long coding runs. Unlike
  // the heartbeat above, a user pause STOPS the signal: pausing
  // is the user deliberately stopping work, and the signal must
  // never run when no session is active. A work/rest break
  // (status "break") is still a running session, so the signal
  // continues through it — the typing loop pauses at the event
  // boundary during a break, but the session itself has not
  // stopped. The manager lives in a ref and is created once;
  // the effect only starts/stops it, so toggling the setting
  // mid-session takes effect without rebuilding anything else.
  // The manager pulses once immediately on start, so the status
  // bar shows the first pulse right away.
  const antiIdleRunning =
    sessionActive && status !== "paused" && antiIdleEnabled;
  useEffect(() => {
    if (!antiIdleRunning) {
      antiIdleManagerRef.current?.stop();
      return;
    }
    if (!antiIdleManagerRef.current) {
      antiIdleManagerRef.current = new AntiIdleManager({
        getDriver: () => getKeyboardDriver(),
        onPulse: (info) => {
          setAntiIdlePulseCount(info.count);
          setAntiIdlePath(info.path);
        },
      });
    }
    antiIdleManagerRef.current.start();
    return () => {
      antiIdleManagerRef.current?.stop();
    };
    // Deliberately depends only on the running flag: the manager
    // resolves the driver fresh on every pulse, so a driver
    // change mid-session needs no effect rebuild.
  }, [antiIdleRunning]);

  // Mirror stopSession for the typing loop, which intentionally only
  // restarts when `status` changes (adding it as an effect dep would
  // restart typing whenever the session config changes).
  const stopSessionRef = useRef(stopSession);
  useEffect(() => {
    stopSessionRef.current = stopSession;
  }, [stopSession]);

  // Latest session values for the typing loop, which intentionally only
  // restarts when `status` changes (adding these as effect deps would
  // restart typing on every keystroke / file change).
  const sessionSnapshotRef = useRef({ agentMode, config, cycleCount, files, tasks });
  useEffect(() => {
    sessionSnapshotRef.current = { agentMode, config, cycleCount, files, tasks };
  }, [agentMode, config, cycleCount, files, tasks]);

  // ---- VS Code IDE integration effects (Agent 5) -----------------
  // These read/write only the new IDE state above. They never touch
  // the typing loop's deps ([status, ...]) or sessionSnapshotRef's
  // effect, so typing is never restarted by tab/sidebar state.
  const tabsRestoredRef = useRef(false);
  const baselineSetRef = useRef(false);

  useEffect(() => {
    // Restore persisted tabs once the workspace files are in (the
    // server load replaces INITIAL_FILES), with a 1.5 s fallback so
    // a workspace with no saved state still restores. Only paths
    // are stored, never contents; missing paths drop silently.
    if (tabsRestoredRef.current) return;
    const restore = (tree: FileNode[]) => {
      if (tabsRestoredRef.current) return;
      tabsRestoredRef.current = true;
      const persisted = loadPersistedTabs();
      if (!persisted || persisted.openPaths.length === 0) return;
      const valid = persisted.openPaths.filter((p) =>
        findFileByPath(tree, p)
      );
      if (valid.length === 0) return;
      setOpenTabs(
        valid.map((p) => ({
          path: p,
          language: findFileByPath(tree, p)?.language ?? detectLanguage(p),
        }))
      );
      if (persisted.activePath && valid.includes(persisted.activePath)) {
        setSelectedPath(persisted.activePath);
      } else {
        setSelectedPath(valid[0]);
      }
      setRecentFiles(valid.slice(0, 5));
    };
    if (files !== INITIAL_FILES) {
      // Deferred to a microtask so the effect only schedules the
      // update instead of setting state synchronously during render.
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) restore(files);
      });
      return () => {
        cancelled = true;
      };
    }
    const t = window.setTimeout(
      () => restore(sessionSnapshotRef.current.files),
      1500
    );
    return () => window.clearTimeout(t);
  }, [files]);

  useEffect(() => {
    if (!tabsRestoredRef.current) return;
    savePersistedTabs(
      openTabs.map((t) => t.path),
      selectedPath || null
    );
  }, [openTabs, selectedPath]);

  useEffect(() => {
    // "Last loaded" snapshot for Source Control: the tree as loaded
    // from the server (same timing as the tab restore above).
    if (baselineSetRef.current) return;
    if (files !== INITIAL_FILES) {
      baselineSetRef.current = true;
      // Deferred to a microtask (same pattern as the tab restore).
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setBaselineFiles(files);
      });
      return () => {
        cancelled = true;
      };
    }
    const t = window.setTimeout(() => {
      if (!baselineSetRef.current) {
        baselineSetRef.current = true;
        setBaselineFiles(sessionSnapshotRef.current.files);
      }
    }, 1500);
    return () => window.clearTimeout(t);
  }, [files]);

  useEffect(() => {
    // Restore the bottom-panel height persisted by BottomPanel.
    // Deferred to a microtask (same pattern as the tab restore).
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(
          BOTTOM_PANEL_HEIGHT_STORAGE_KEY
        );
        if (raw) {
          const n = Number(raw);
          if (Number.isFinite(n)) {
            setTerminalHeight(clampBottomPanelHeight(n));
          }
        }
      } catch {
        // Keep the default 140.
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    saveEditorSettings(editorSettings);
  }, [editorSettings]);

  useEffect(() => {
    // A manual edit is "dirty" until the workspace save succeeds.
    if (saveStatus !== "saved") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setDirtyPaths([]);
    });
    return () => {
      cancelled = true;
    };
  }, [saveStatus]);

  useEffect(() => {
    // Keep the tab strip in sync with the active file: the typing
    // engine, quick open, search results and problems all select
    // files by setting selectedPath, and every selected file must
    // have a tab. AI typing never marks a tab dirty — only
    // handleManualEdit does.
    if (!selectedPath) return;
    // Deferred to a microtask so the effect only schedules the
    // update instead of setting state synchronously during render.
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setOpenTabs((prev) =>
        prev.some((t) => t.path === selectedPath)
          ? prev
          : [
              ...prev,
              {
                path: selectedPath,
                language:
                  findFileByPath(files, selectedPath)?.language ??
                  detectLanguage(selectedPath),
              },
            ]
      );
    });
    return () => {
      cancelled = true;
    };
  }, [selectedPath, files]);

  // Check server-side AI agent availability & auth session
  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated) {
          setUserEmail(data.user?.email ?? null);
          setUserRole(data.user?.role ?? null);
          if (
            data.user?.accessStatus === "expired" ||
            data.user?.accessStatus === "suspended"
          ) {
            router.push("/pricing");
          }
        }
      })
      .catch(() => {});

    fetch("/api/agent/status")
      .then((res) => res.json())
      .then((data) => {
        if (data.liveAvailable) {
          setAgentMode("live");
          setAgentReason(undefined);
        } else if (data.libraryAvailable) {
          setAgentMode("library");
          setAgentReason(data.reason);
        } else {
          setAgentMode("demo");
          setAgentReason(data.reason);
        }
      })
      .catch(() => {
        setAgentMode("demo");
        setAgentReason("Unable to reach /api/agent/status.");
      });

    // Load saved project files & coding progress if present
    fetch("/api/agent/workspace")
      .then((res) => res.json())
      .then((data) => {
        if (data.exists && data.state) {
          if (Array.isArray(data.state.files)) {
            setFiles(data.state.files);
            // The loaded tree IS the last saved state: seed the save
            // guard with it, so a stale snapshot can never overwrite
            // a file version the server already holds.
            lastSavedFilesRef.current = data.state.files;
          }
          if (Array.isArray(data.state.tasks)) setTasks(data.state.tasks);
          if (Array.isArray(data.state.activities))
            setActivities(data.state.activities);
          if (typeof data.state.previewHtml === "string")
            setPreviewHtml(data.state.previewHtml);
        }
      })
      .catch(() => {});
  }, [router]);

  // Load the persistent task history (server-side; localStorage
  // fallback when signed out). The agent uses it to skip tasks it
  // has already done.
  useEffect(() => {
    let cancelled = false;
    void loadTaskHistory().then((data) => {
      if (cancelled) return;
      completedTaskIdsRef.current = data.completedIds;
      setCompletedTaskIds(data.completedIds);
      setTaskCycle(data.cycle);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save lives with the save machinery above (trailing 1.2 s
  // save + 10 s max-interval save while a session is active, plus
  // explicit flushes on stop / pause / file completion). The old
  // 1200 ms debounce here never fired during continuous typing,
  // because every keystroke reset it.

  const appendTerminal = (
    text: string,
    type: TerminalLine["type"] = "stdout"
  ) => {
    setTerminalLines((prev) => [
      ...prev.slice(-150),
      {
        id: `term-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        type,
        timestamp: nowTime(),
      },
    ]);
  };

  const appendActivity = (
    message: string,
    type: ActivityEvent["type"],
    detail?: string
  ) => {
    setActivities((prev) => [
      {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        message,
        detail,
        type,
        timestamp: nowTime(),
      },
      ...prev.slice(0, 49),
    ]);
  };

  // ---- VS Code IDE integration helpers (Agent 5) ---------------
  // All of these are plain functions recreated each render (like the
  // other handlers in this file); the once-registered key handler
  // below reaches them through refs / stable setState only, so the
  // typing loop's effect deps are untouched.

  const appendOutput = (
    text: string,
    type: TerminalLine["type"] = "stdout"
  ) => {
    setOutputLines((prev) => [
      ...prev.slice(-150),
      {
        id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        type,
        timestamp: nowTime(),
      },
    ]);
  };

  // Run one allow-listed workspace command via POST /api/agent/command
  // and report its REAL result: stdout/stderr plus the exit code.
  // The server returns HTTP 200 even on failure, so the exit code
  // and stderr are read from the body, never from the status. Used
  // by the Run menu / Run & Debug panel (echo on) and by the
  // terminal input (echo off — TerminalPanel already echoes it).
  const runAgentCommand = useCallback(
    async (command: string, opts?: { echoCommand?: boolean }) => {
      if (commandBusyRef.current) {
        appendTerminal("A command is already running.", "info");
        return;
      }
      commandBusyRef.current = true;
      setCommandBusy(true);
      if (opts?.echoCommand !== false) {
        appendTerminal(`$ ${command}`, "command");
      }
      appendOutput(`$ ${command}`, "command");
      try {
        const res = await fetch("/api/agent/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
          const msg =
            typeof data.error === "string"
              ? data.error
              : `Command failed (${res.status})`;
          appendTerminal(msg, "stderr");
          appendOutput(msg, "stderr");
        } else {
          if (data.stdout) {
            appendTerminal(data.stdout, "stdout");
            appendOutput(data.stdout, "stdout");
          }
          if (data.stderr) {
            appendTerminal(data.stderr, "stderr");
            appendOutput(data.stderr, "stderr");
          }
          const code =
            typeof data.exitCode === "number" ? data.exitCode : 0;
          const done = `exit code ${code}`;
          appendTerminal(
            `$ ${command} — ${done}`,
            code === 0 ? "success" : "stderr"
          );
          appendOutput(done, code === 0 ? "success" : "stderr");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Command failed";
        appendTerminal(msg, "stderr");
        appendOutput(msg, "stderr");
      } finally {
        commandBusyRef.current = false;
        setCommandBusy(false);
      }
    },
    // appendTerminal / appendOutput only use functional setState.
    []
  );

  // Terminal input: the command already passed TerminalPanel's
  // stricter client-side validation (allow-list + no shell
  // metacharacters / `..`); the server re-validates. Never echo
  // here — TerminalPanel already echoed the command.
  const handleTerminalCommand = (command: string) => {
    void runAgentCommand(command, { echoCommand: false });
  };

  const openFileInTab = (path: string) => {
    if (!path) return;
    setOpenTabs((prev) =>
      prev.some((t) => t.path === path)
        ? prev
        : [...prev, { path, language: detectLanguage(path) }]
    );
    setSelectedPath(path);
    setMobileTab("editor");
    setRecentFiles((prev) =>
      [path, ...prev.filter((p) => p !== path)].slice(0, 5)
    );
  };

  const revealLine = useCallback((path: string, line: number) => {
    openFileInTab(path);
    // Let the tab switch + model swap commit before moving the caret.
    window.setTimeout(() => {
      const editor = editorRef.current;
      if (!editor) return;
      const pos = { lineNumber: Math.max(1, line), column: 1 };
      editor.setPosition?.(pos);
      editor.revealPositionInCenterIfOutsideViewport?.(pos);
      editor.focus?.();
    }, 60);
    // openFileInTab only uses stable setState.
  }, []);

  const closeTab = (path: string) => {
    const tabs = openTabsRef.current;
    const remaining = tabs.filter((t) => t.path !== path);
    if (selectedPathRef.current === path) {
      const idx = tabs.findIndex((t) => t.path === path);
      const next =
        remaining[Math.min(Math.max(idx, 0), remaining.length - 1)];
      setSelectedPath(next?.path ?? "");
    }
    setOpenTabs(remaining);
    // Dispose only after the active tab has moved away: the state
    // updates above re-render first, then the model is dropped.
    // (disposeModel's contract: never dispose the displayed model.)
    window.setTimeout(() => {
      disposeModel(path);
    }, 50);
  };

  const closeOtherTabs = (path: string) => {
    const tabs = openTabsRef.current;
    setSelectedPath(path);
    setOpenTabs(
      tabs.some((t) => t.path === path)
        ? tabs.filter((t) => t.path === path)
        : [{ path, language: detectLanguage(path) }]
    );
    tabs
      .filter((t) => t.path !== path)
      .forEach((t) => {
        window.setTimeout(() => {
          disposeModel(t.path);
        }, 50);
      });
  };

  const closeAllTabs = () => {
    const tabs = openTabsRef.current;
    setOpenTabs([]);
    setSelectedPath("");
    tabs.forEach((t) => {
      window.setTimeout(() => {
        disposeModel(t.path);
      }, 50);
    });
  };

  const reorderTabs = (from: number, to: number) => {
    setOpenTabs((prev) => {
      if (from < 0 || from >= prev.length || to < 0 || to >= prev.length)
        return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  // Manual edit from the editor (CodeEditorPanel's onChange guard
  // guarantees this is a real keystroke, never an AI sync echo).
  // AI typing must NEVER set dirty — only this path does. Saves go
  // through the existing save flow (flushSaveSoon -> saveWorkspaceNow);
  // no second save path is added.
  const handleManualEdit = (path: string, newContent: string) => {
    setFiles((prev) =>
      upsertFileInTree(
        prev,
        path,
        newContent,
        findFileByPath(prev, path)?.language ?? detectLanguage(path)
      )
    );
    setDirtyPaths((prev) =>
      prev.includes(path) ? prev : [...prev, path]
    );
    flushSaveSoon();
  };

  const handleCreateFile = (parentPath: string, name: string) => {
    const node = createFileNode(parentPath, name);
    setFiles((prev) => insertNode(prev, parentPath, node));
    openFileInTab(node.path);
    appendActivity(`Created ${node.path}`, "create");
    flushSaveSoon();
  };

  const handleCreateFolder = (parentPath: string, name: string) => {
    const node = createFolderNode(parentPath, name);
    setFiles((prev) => insertNode(prev, parentPath, node));
    appendActivity(`Created folder ${node.path}`, "create");
    flushSaveSoon();
  };

  const handleRename = (oldPath: string, newPath: string) => {
    const prefix = `${oldPath}/`;
    const rewrite = (p: string) =>
      p === oldPath || p.startsWith(prefix)
        ? newPath + p.slice(oldPath.length)
        : p;
    setFiles((prev) => renameNode(prev, oldPath, newPath));
    setOpenTabs((prev) =>
      prev.map((t) => ({ ...t, path: rewrite(t.path) }))
    );
    if (
      selectedPath === oldPath ||
      selectedPath.startsWith(prefix)
    ) {
      setSelectedPath(rewrite(selectedPath));
    }
    if (aiEditingPath === oldPath || aiEditingPath?.startsWith(prefix)) {
      setAiEditingPath(rewrite(aiEditingPath));
    }
    setDirtyPaths((prev) => prev.map(rewrite));
    appendActivity(`Renamed ${oldPath} to ${newPath}`, "edit");
    flushSaveSoon();
  };

  const handleDelete = (path: string, isFolder: boolean) => {
    void isFolder;
    const prefix = `${path}/`;
    const wasActive =
      selectedPathRef.current === path ||
      selectedPathRef.current.startsWith(prefix);
    const remaining = openTabsRef.current.filter(
      (t) => t.path !== path && !t.path.startsWith(prefix)
    );
    const removed = openTabsRef.current.filter(
      (t) => t.path === path || t.path.startsWith(prefix)
    );
    setFiles((prev) => removeNode(prev, path));
    setOpenTabs(remaining);
    if (wasActive) setSelectedPath(remaining[0]?.path ?? "");
    if (aiEditingPath === path || aiEditingPath?.startsWith(prefix)) {
      setAiEditingPath(null);
    }
    setDirtyPaths((prev) =>
      prev.filter((p) => p !== path && !p.startsWith(prefix))
    );
    removed.forEach((t) => {
      window.setTimeout(() => {
        disposeModel(t.path);
      }, 50);
    });
    appendActivity(`Deleted ${path}`, "system");
    flushSaveSoon();
  };

  // Search replace: apply to the file text via upsertFileInTree (the
  // single source of truth) and save through the existing flow.
  // Matches are applied bottom-up per file so earlier offsets stay
  // valid. SearchMatch.matchStart is a 0-based offset in the line.
  const handleReplaceOne = (match: SearchMatch, replacement: string) => {
    const file = findFileByPath(files, match.path);
    if (!file || typeof file.content !== "string") return;
    const lines = file.content.split("\n");
    const lineIdx = match.line - 1;
    const lineText = lines[lineIdx] ?? "";
    const start = match.matchStart ?? match.column - 1;
    const len = match.matchLength ?? match.matchText?.length ?? 0;
    lines[lineIdx] =
      lineText.slice(0, start) +
      replacement +
      lineText.slice(start + len);
    setFiles((prev) =>
      upsertFileInTree(
        prev,
        match.path,
        lines.join("\n"),
        file.language ?? "typescript"
      )
    );
    setDirtyPaths((prev) =>
      prev.includes(match.path) ? prev : [...prev, match.path]
    );
    flushSaveSoon();
  };

  const handleReplaceAll = (
    matches: SearchMatch[],
    replacement: string
  ) => {
    const byPath = new Map<string, SearchMatch[]>();
    for (const m of matches) {
      const list = byPath.get(m.path) ?? [];
      list.push(m);
      byPath.set(m.path, list);
    }
    let nextFiles = files;
    byPath.forEach((list, path) => {
      const file = findFileByPath(nextFiles, path);
      if (!file || typeof file.content !== "string") return;
      const lines = file.content.split("\n");
      const sorted = [...list].sort(
        (a, b) =>
          b.line - a.line ||
          (b.matchStart ?? b.column - 1) - (a.matchStart ?? a.column - 1)
      );
      for (const m of sorted) {
        const li = m.line - 1;
        const lt = lines[li] ?? "";
        const start = m.matchStart ?? m.column - 1;
        const len = m.matchLength ?? m.matchText?.length ?? 0;
        lines[li] =
          lt.slice(0, start) + replacement + lt.slice(start + len);
      }
      nextFiles = upsertFileInTree(
        nextFiles,
        path,
        lines.join("\n"),
        file.language ?? "typescript"
      );
    });
    setFiles(nextFiles);
    setDirtyPaths((prev) => [
      ...new Set([...prev, ...byPath.keys()]),
    ]);
    flushSaveSoon();
  };

  const goToLinePrompt = () => {
    const raw = window.prompt("Go to line:", "1");
    if (raw === null) return;
    const line = Math.floor(Number(raw));
    if (Number.isFinite(line) && line >= 1) {
      revealLine(selectedPathRef.current, line);
    }
  };

  const cycleTabs = () => {
    const tabs = openTabsRef.current;
    if (tabs.length < 2) return;
    const idx = tabs.findIndex((t) => t.path === selectedPathRef.current);
    const next = tabs[(idx + 1) % tabs.length];
    if (next) openFileInTab(next.path);
  };

  const nextUntitledName = (
    base: string,
    ext: string,
    kind: "file" | "folder"
  ) => {
    let n = 0;
    let name = kind === "file" ? `${base}${ext}` : base;
    while (findFileByPath(files, name)) {
      n += 1;
      name = kind === "file" ? `${base}-${n}${ext}` : `${base}-${n}`;
    }
    return name;
  };

  const showSidebarView = (view: ActivityView) => {
    setActiveView(view);
    setShowPanels(true);
    setSidebarOpen(true);
  };

  const handleMenuAction = (actionId: MenuActionId) => {
    const editor = editorRef.current;
    const trigger = (handlerId: string) =>
      editor?.trigger?.("codebona", handlerId);
    switch (actionId) {
      case "file.new-file":
        handleCreateFile("", nextUntitledName("untitled", ".ts", "file"));
        showSidebarView("explorer");
        return;
      case "file.new-folder":
        handleCreateFolder("", nextUntitledName("new-folder", "", "folder"));
        showSidebarView("explorer");
        return;
      case "file.open-file":
        setFileSearchOpen(true);
        return;
      case "file.save":
      case "file.save-all":
        flushSaveSoon();
        return;
      case "file.close-tab":
        if (selectedPathRef.current) closeTab(selectedPathRef.current);
        return;
      case "edit.undo":
        trigger("undo");
        return;
      case "edit.redo":
        trigger("redo");
        return;
      case "edit.find":
        trigger("actions.find");
        return;
      case "edit.replace":
        trigger("editor.action.startFindReplaceAction");
        return;
      case "edit.select-all":
        trigger("editor.action.selectAll");
        return;
      case "view.explorer":
        showSidebarView("explorer");
        return;
      case "view.search":
        showSidebarView("search");
        return;
      case "view.terminal":
        setBottomTab("terminal");
        setShowTerminal((v) => !v);
        return;
      case "view.problems":
        setShowTerminal(true);
        setBottomTab("problems");
        return;
      case "view.toggle-sidebar": {
        const next = !sidebarOpenRef.current;
        setSidebarOpen(next);
        if (next) setShowPanels(true);
        return;
      }
      case "view.toggle-fullscreen":
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void document.documentElement
            .requestFullscreen()
            .catch(() => {});
        }
        return;
      case "go.go-to-line":
        goToLinePrompt();
        return;
      case "go.quick-open":
        setFileSearchOpen(true);
        return;
      case "go.switch-editor":
        cycleTabs();
        return;
      case "run.run-tests":
        void runAgentCommand("npm test");
        return;
      case "run.build-project":
        void runAgentCommand("npm run build");
        return;
      case "run.type-check":
        void runAgentCommand("npx tsc --noEmit");
        return;
      case "terminal.new-terminal":
        setTerminalLines([
          {
            id: `init-${Date.now()}-1`,
            text: "CodeBona AI Workspace initialized.",
            type: "info",
            timestamp: "--:--:--",
          },
          {
            id: `init-${Date.now()}-2`,
            text: 'Click "Start Coding" to configure your task and session timer.',
            type: "stdout",
            timestamp: "--:--:--",
          },
        ]);
        return;
      case "terminal.toggle-terminal":
        setShowTerminal((v) => !v);
        return;
      case "terminal.clear-terminal":
        setTerminalLines([]);
        return;
      case "help.keyboard-shortcuts":
        setHelpOpen(true);
        return;
      default:
        // Disabled in the menu (selection actions, appearance,
        // documentation, about) — no handler, never a dead click.
        return;
    }
  };

  const handleIdeCommand = (actionId: IdeCommandActionId) => {
    switch (actionId) {
      case "ide.toggle-sidebar":
        handleMenuAction("view.toggle-sidebar");
        return;
      case "ide.toggle-terminal":
        handleMenuAction("view.terminal");
        return;
      case "ide.open-explorer":
        handleMenuAction("view.explorer");
        return;
      case "ide.open-search":
        handleMenuAction("view.search");
        return;
      case "ide.open-problems":
        handleMenuAction("view.problems");
        return;
      case "ide.save":
        handleMenuAction("file.save");
        return;
      case "ide.save-all":
        handleMenuAction("file.save-all");
        return;
      case "ide.go-to-line":
        handleMenuAction("go.go-to-line");
        return;
      case "ide.run-tests":
        handleMenuAction("run.run-tests");
        return;
      case "ide.build-project":
        handleMenuAction("run.build-project");
        return;
      case "ide.type-check":
        handleMenuAction("run.type-check");
        return;
    }
  };

  // ActivityBar routing. 'accounts' has no sidebar panel: admins go
  // to /admin, everyone else to /login (the account route). 'run-debug'
  // opens the Run & Debug panel AND the bottom panel (terminal tab) —
  // there is no debugger backend, so the panel is the checks panel.
  const handleActivitySelect = (view: ActivityView) => {
    if (view === "accounts") {
      if (userRole === "admin") router.push("/admin");
      else router.push("/login");
      return;
    }
    if (view === "run-debug") {
      showSidebarView("run-debug");
      setShowTerminal(true);
      setBottomTab("terminal");
      return;
    }
    showSidebarView(view);
  };

  const handleClearBottomTab = (tab: BottomPanelTab) => {
    if (tab === "terminal") setTerminalLines([]);
    else if (tab === "output") setOutputLines([]);
    else if (tab === "debug") setDebugLines([]);
  };

  const handleRefreshSourceControl = () => {
    // Re-baseline "changed since last loaded" on the current tree.
    setBaselineFiles(files);
  };

  const handleStartSession = async (nextConfig: SessionConfig) => {
    const trialRes = await fetch("/api/trial/start", { method: "POST" });
    if (trialRes.status === 403) {
      router.push("/pricing");
      return;
    }

    // Refresh the persistent task history first: the record may have
    // changed since the page loaded (another tab, or the API), and
    // the filter below must see the latest done list — otherwise a
    // task recorded done elsewhere would be picked again.
    const freshHistory = await loadTaskHistory();
    completedTaskIdsRef.current = freshHistory.completedIds;
    setCompletedTaskIds(freshHistory.completedIds);
    setTaskCycle(freshHistory.cycle);

    const libraryMatches = findLibrarySteps(
      nextConfig.task,
      nextConfig.codingLength ?? codingLengthRef.current
    );
    // Remember the length for auto-selected follow-up tasks.
    const sessionLength = nextConfig.codingLength ?? codingLengthRef.current;
    setCodingLength(sessionLength);
    codingLengthRef.current = sessionLength;
    // Never pick a task already done in this cycle. If every match
    // is done, start a new cycle (marked clearly in the terminal
    // and activity feed) and use them again. Filter by recipeId, not
    // step id: in Full mode a recipe has several steps (primary +
    // supporting files) that share one recipeId, and an extra file
    // must never be selected on its own after its recipe is done.
    let startedNewCycle = 0;
    let effectiveMatches = libraryMatches.filter(
      (m) => !completedTaskIdsRef.current.includes(m.recipeId)
    );
    if (libraryMatches.length > 0 && effectiveMatches.length === 0) {
      const nextCycle = taskCycle + 1;
      setTaskCycle(nextCycle);
      completedTaskIdsRef.current = [];
      setCompletedTaskIds([]);
      void resetTaskCycle();
      effectiveMatches = libraryMatches;
      // Noted after setActivities([]) below, so the message is not
      // wiped by the session reset.
      startedNewCycle = nextCycle;
    }
    const newPlan =
      effectiveMatches.length > 0
        ? {
            tasks: effectiveMatches.map((m) => ({
              id: m.id,
              title: `${m.title} (${m.filePath})`,
              status: "pending" as const,
              filePath: m.filePath,
            })),
            steps: effectiveMatches.map((m) => ({
              id: m.id,
              taskTitle: `${m.title} (${m.filePath})`,
              action: "create" as const,
              filePath: m.filePath,
              language: m.language,
              code: m.content,
              recipeId: m.recipeId,
            })),
          }
        : { tasks: [], steps: [] };

    planRef.current = newPlan;
    stepIndexRef.current = 0;
    charIndexRef.current = 0;
    typingPlanRef.current = null;
    typingPlanStepIdRef.current = null;
    typingEventIndexRef.current = 0;
    typedSoFarRef.current = "";
    typingStopRef.current = false;
    typingPausedRef.current = false;
    setTypingRunState("idle");

    // Starting a session must NOT wipe the user's files. It used to
    // reset the whole tree to INITIAL_FILES here, which discarded any
    // manual edit (and anything the user had created) and then let
    // the autosave persist that reset — a saved edit reverted to its
    // initial content. The typing engine overwrites the files it
    // types into via upsertFileInTree anyway (creating them when
    // missing), so the template reset bought nothing; the live tree
    // is kept as-is. Only the session focus moves to App.tsx, and
    // only when that file actually exists in the current tree.
    if (findFileByPath(workspaceSnapshotRef.current.files, "src/components/App.tsx")) {
      setSelectedPath("src/components/App.tsx");
      setOpenTabs([{ path: "src/components/App.tsx", language: "typescript" }]);
    }
    setAiEditingPath(null);
    setTasks(newPlan.tasks);
    setCurrentTaskTitle(newPlan.steps[0]?.taskTitle ?? null);
    setPreviewHtml(DEFAULT_PREVIEW_HTML);
    setActivities([]);
    appendTerminal(`$ codebona start --task "${nextConfig.task}"`, "command");
    if (startedNewCycle > 0) {
      appendTerminal(
        `↻ Starting task cycle ${startedNewCycle} — all matching tasks were already done.`,
        "info"
      );
      appendActivity(
        `Starting task cycle ${startedNewCycle}`,
        "system",
        "All matching tasks had already been done once"
      );
    }

    if (agentMode === "demo" && effectiveMatches.length === 0) {
      const msg =
        "No suitable recipe found in codebona-library-agent.json for this task. Try keywords like landing, contact, faq, dark mode, tabs, modal, python, java, sql, test, or readme.";
      appendTerminal(msg, "info");
      appendActivity(msg, "system");
    } else {
      appendActivity(
        agentMode === "live"
          ? "Started live AI coding session"
          : `Started Library Mode (${effectiveMatches.length} matching recipes)`,
        "system"
      );
    }

    // Code-only mode (on by default): while the session is coding,
    // only code is on screen. The session settings modal can turn
    // it off, in which case the session runs in the normal
    // workspace instead.
    const sessionCodeOnly = nextConfig.codeOnlyMode ?? codeOnlyModeRef.current;
    setCodeOnlyMode(sessionCodeOnly);
    codeOnlyModeRef.current = sessionCodeOnly;
    // Keep-alive for this session (heartbeat + wake lock + resume
    // state), from the session settings modal. Default on.
    const sessionKeepAlive =
      nextConfig.keepAliveEnabled ?? keepAliveEnabledRef.current;
    setKeepAliveEnabled(sessionKeepAlive);
    keepAliveEnabledRef.current = sessionKeepAlive;
    // Anti-idle for this session (F15 once a minute while the
    // session runs), from the session settings modal. Default on.
    // The pulse state is reset so the status bar starts at 0 for
    // the new session instead of showing the previous one's count.
    const sessionAntiIdle =
      nextConfig.antiIdleEnabled ?? antiIdleEnabledRef.current;
    setAntiIdleEnabled(sessionAntiIdle);
    antiIdleEnabledRef.current = sessionAntiIdle;
    setAntiIdlePulseCount(0);
    setAntiIdlePath(null);
    // Human mistakes for this session (occasional slip, then
    // fix), from the session settings modal. Default on. The
    // completed-cycle count is reset so the smoke-test handle
    // starts at 0 for the new session.
    const sessionHumanErrors =
      nextConfig.humanErrorsEnabled ?? humanErrorsEnabledRef.current;
    setHumanErrorsEnabled(sessionHumanErrors);
    humanErrorsEnabledRef.current = sessionHumanErrors;
    mistakeCycleRef.current = null;
    mistakeCyclesCompletedRef.current = 0;
    // Keyboard driver for this session, from the session settings
    // modal. Default "monaco". The typing loop reads it through
    // getKeyboardDriver(), which rebuilds the driver when it changes.
    const sessionDriver =
      nextConfig.keyboardDriver ?? keyboardDriverRef.current;
    setKeyboardDriver(sessionDriver);
    keyboardDriverRef.current = sessionDriver;
    // A fresh session start is not an interruption: any stale
    // resume state from a previous run is discarded.
    clearTypingResume();
    setResumeState(null);

    setShowPanels(false);
    setShowTerminal(true);
    setIsCodingModeOpen(sessionCodeOnly);
    // Fresh session stats for the summary shown when it ends.
    setSessionStats({ filesDone: 0, charsTyped: 0, startedAt: Date.now() });
    setSummaryData(null);
    setSummaryOpen(false);
    startSession(nextConfig);
  };

  const handleConnectLocalFolder = async () => {
    if (!isLocalFolderSyncSupported()) {
      appendTerminal(
        "Local Folder Sync requires Chrome, Edge, or another browser supporting the File System Access API.",
        "stderr"
      );
      return;
    }
    try {
      const handle = await pickLocalFolder();
      if (handle) {
        localDirHandleRef.current = handle;
        setLocalFolderName(handle.name);
        appendTerminal(
          `✓ Connected local folder "${handle.name}" for live VS Code sync.`,
          "success"
        );
        appendActivity(`Connected local folder: ${handle.name}`, "system");
      }
    } catch {
      // User cancelled picker
    }
  };

  const handleToggleBridge = () => {
    if (!bridgeRef.current) {
      bridgeRef.current = new VSCodeBridgeClient((connected) => {
        setBridgeConnected(connected);
        if (connected) {
          appendTerminal(
            "✓ Connected to VS Code WebSocket Bridge (ws://127.0.0.1:4545).",
            "success"
          );
          appendActivity("Connected to VS Code WebSocket Bridge", "system");
        }
      });
    }
    if (bridgeConnected) {
      bridgeRef.current.disconnect();
      appendTerminal("Disconnected from VS Code Bridge.", "info");
    } else {
      bridgeRef.current.connect();
    }
  };

  // Session Pause / Resume also pause / resume the typing run, so
  // the typist and the session timer stay in step.
  const handlePauseSession = () => {
    if (typingRunState === "typing") handlePauseTyping();
    // Save what has been typed so far before pausing.
    flushSaveSoon();
    pauseSession();
  };
  const handleResumeSession = () => {
    typingStopRef.current = false;
    if (typingRunState === "paused") handleResumeTyping();
    resumeSession();
  };

  // Work/rest break: pause typing cleanly at the current event
  // boundary instead of letting the timer kill it mid-file. The
  // plan and event index are preserved in refs, so when the break
  // ends typing resumes exactly where it left off — no character
  // is lost and no file is restarted. A deliberate user pause is
  // tracked separately (userPausedRef) so the break handler never
  // clears it. The break itself is NOT deferred: a 15,000-char
  // file takes ~50 minutes at Fast, and deferring every break
  // until the file finishes would blow past the work intervals
  // entirely. Pausing at the boundary and resuming after the rest
  // is the safer choice, and the resume state is saved on break
  // entry too, so even a reload during a break recovers.
  useEffect(() => {
    // State updates are deferred to a microtask so the effect only
    // schedules them instead of setting state synchronously during
    // render (see the same pattern elsewhere in this file).
    if (status === "break") {
      if (typingRunState === "typing") {
        typingPausedRef.current = true;
        breakPausedRef.current = true;
        queueMicrotask(() => setTypingRunState("paused"));
        appendTerminal(
          "Break — typing paused at a safe point; it resumes automatically when the break ends.",
          "info"
        );
      }
      persistTypingResume();
      queueMicrotask(() => flushSaveSoon());
    } else if (status === "working" && breakPausedRef.current) {
      breakPausedRef.current = false;
      if (!userPausedRef.current) {
        typingPausedRef.current = false;
        queueMicrotask(() => setTypingRunState("typing"));
        appendTerminal(
          "Break over — typing resumed where it left off.",
          "info"
        );
      }
    }
    // Runs only on status changes by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // ---- Resume an interrupted session -------------------------------
  // After a reload / tab close / network drop mid-file, the resume
  // banner (rendered below, in the normal workspace only) offers
  // to continue exactly where typing stopped. The full file content
  // is regenerated from the library recipe; the saved text must be
  // a prefix of it, otherwise the file is retyped from scratch.
  const handleResumeInterrupted = useCallback(async () => {
    const saved = loadTypingResume();
    if (!saved) {
      setResumeState(null);
      return;
    }
    // Refresh the task history first, like a fresh session start:
    // the record may have changed since the page loaded.
    const freshHistory = await loadTaskHistory();
    completedTaskIdsRef.current = freshHistory.completedIds;
    setCompletedTaskIds(freshHistory.completedIds);
    setTaskCycle(freshHistory.cycle);

    const steps = findLibrarySteps(saved.task, saved.codingLength);
    const step = steps.find((s) => s.filePath === saved.filePath);
    if (!step) {
      appendTerminal(
        `Could not find the interrupted file ${saved.filePath} in the library — starting a fresh session instead.`,
        "stderr"
      );
      clearTypingResume();
      setResumeState(null);
      setIsConfigOpen(true);
      return;
    }
    const savedFile = findFileByPath(files, saved.filePath)?.content ?? "";
    // Only resume from the saved text when it is a prefix of the
    // regenerated file. If it was edited elsewhere and no longer
    // matches, retype from scratch rather than corrupting text.
    const resumeFrom =
      savedFile.length > 0 && step.content.startsWith(savedFile)
        ? savedFile
        : "";

    // Seed the typing loop with a plan for the remaining suffix
    // only: the finished text is still exactly the full file.
    const resumeStep = {
      id: step.id,
      taskTitle: `${step.title} (${step.filePath})`,
      action: "create" as const,
      filePath: step.filePath,
      language: step.language,
      code: step.content,
      recipeId: step.recipeId,
    };
    planRef.current = {
      tasks: [
        {
          id: step.id,
          title: `${step.title} (${step.filePath})`,
          status: "in_progress",
          filePath: step.filePath,
        },
      ],
      steps: [resumeStep],
    };
    stepIndexRef.current = 0;
    charIndexRef.current = resumeFrom.length;
    typingPlanRef.current = planHumanTyping(
      step.content.slice(resumeFrom.length),
      typingSpeedRef.current,
      { mistakes: humanErrorsEnabledRef.current }
    );
    typingPlanStepIdRef.current = step.id;
    typingEventIndexRef.current = 0;
    typedSoFarRef.current = resumeFrom;
    // Resumed after an interruption: part of this file was typed
    // in an earlier session, so no measured time is recorded for
    // it — the estimate is shown instead (see stepStartedAtRef).
    stepStartedAtRef.current = null;
    typingStopRef.current = false;
    typingPausedRef.current = false;
    userPausedRef.current = false;
    breakPausedRef.current = false;

    setFiles((prev) =>
      upsertFileInTree(prev, step.filePath, resumeFrom, step.language)
    );
    setSelectedPath(step.filePath);
    setOpenTabs([{ path: step.filePath, language: step.language }]);
    setAiEditingPath(step.filePath);
    setTasks(planRef.current.tasks);
    setCurrentTaskTitle(`${step.title} (${step.filePath})`);
    setTypingRunState(humanModeRef.current ? "typing" : "idle");
    setShowPanels(false);
    setShowTerminal(true);

    // The interruption is now live again: clear the stored resume
    // state (it is re-saved throttled as typing continues) and
    // start a fresh timer with the saved durations.
    clearTypingResume();
    setResumeState(null);
    appendTerminal(
      `↻ Resumed coding from ${resumeFrom.length}/${step.content.length} chars in ${step.filePath} — no text lost, nothing retyped.`,
      "success"
    );
    appendActivity(
      `Resumed coding ${step.filePath}`,
      "system",
      `${resumeFrom.length} of ${step.content.length} characters were already typed`
    );
    const sessionCodeOnly = saved.codeOnlyMode;
    setCodeOnlyMode(sessionCodeOnly);
    codeOnlyModeRef.current = sessionCodeOnly;
    setIsCodingModeOpen(sessionCodeOnly);
    startSession({
      task: saved.task,
      totalDurationMinutes: saved.totalDurationMinutes,
      workIntervalMinutes: saved.workIntervalMinutes,
      restIntervalMinutes: saved.restIntervalMinutes,
      codingLength: saved.codingLength,
      codeOnlyMode: sessionCodeOnly,
      keepAliveEnabled: keepAliveEnabledRef.current,
    });
  }, [files, startSession]);
  const handleDiscardResume = useCallback(() => {
    clearTypingResume();
    setResumeState(null);
  }, []);

  const handleStopSession = () => {
    typingAbortControllerRef.current?.abort();
    typingStopRef.current = true;
    typingPausedRef.current = false;
    userPausedRef.current = false;
    breakPausedRef.current = false;
    // If the session ends mid-mistake, the file is rolled back
    // to the last correct prefix (live tree here, disk in the
    // save below) — a slip is never the finished result.
    rollbackOpenMistakeCycle();
    setTypingRunState("idle");
    setAiEditingPath(null);
    setShowPanels(true);
    // A deliberate stop is a finished session, not an interruption:
    // no resume offer after it.
    clearTypingResume();
    setResumeState(null);
    appendTerminal("Session stopped by user.", "stderr");
    appendActivity("Session stopped", "system");
    // Flush before the status flips to idle (idle skips saving),
    // and once more after the final activity lands.
    flushSaveSoon();
    stopSession();
    // Show what the session produced, if it produced anything.
    if (sessionStatsRef.current.filesDone > 0) {
      window.setTimeout(() => openSessionSummary(), 0);
    }
  };

  // Desktop shell (Tauri) only: tray / menu actions and the
  // always-on-top pin. The tray menu emits "desktop-action"
  // events; Start opens the session config when idle (or resumes
  // a paused session), Pause toggles pause/resume, Stop stops.
  // Handlers are read through refs so the subscription is created
  // once and never goes stale. No-op in the browser.
  const desktopHandlersRef = useRef({
    status,
    handlePauseSession,
    handleResumeSession,
    handleStopSession,
  });
  // Keep the tray-action handlers fresh after every render, so the
  // once-created subscription never calls a stale closure.
  useEffect(() => {
    desktopHandlersRef.current = {
      status,
      handlePauseSession,
      handleResumeSession,
      handleStopSession,
    };
  });
  useEffect(() => {
    // Deferred to a microtask so the effect only schedules the
    // state update instead of setting it synchronously (the same
    // pattern this file uses elsewhere for cascading renders).
    queueMicrotask(() => setInTauri(isTauriApp()));
    if (!isTauriApp()) return;
    // Desktop auto-update check (once, on mount): the updater feed
    // is the GitHub Releases latest.json; until a signed release
    // exists this simply finds nothing.
    void checkForAppUpdate().then((update) => {
      if (update) setAppUpdate(update);
    });
    return onDesktopAction((action) => {
      const h = desktopHandlersRef.current;
      if (action === "start-coding") {
        if (h.status === "idle") setIsConfigOpen(true);
        else if (h.status === "paused") h.handleResumeSession();
      } else if (action === "pause-coding") {
        if (h.status === "working" || h.status === "break")
          h.handlePauseSession();
        else if (h.status === "paused") h.handleResumeSession();
      } else if (action === "stop-coding") {
        h.handleStopSession();
      } else if (action === "toggle-always-on-top") {
        const next = !alwaysOnTopRef.current;
        alwaysOnTopRef.current = next;
        setAlwaysOnTop(next);
        tauriSetAlwaysOnTop(next);
      }
    });
  }, []);

  const handleToggleAlwaysOnTop = () => {
    const next = !alwaysOnTopRef.current;
    alwaysOnTopRef.current = next;
    setAlwaysOnTop(next);
    tauriSetAlwaysOnTop(next);
  };

  const handleUploadFile = (fileName: string, content: string) => {
    const filePath = `uploads/${fileName}`;
    const language = detectLanguage(fileName);
    openFileInTab(filePath);
    setFiles((prev) => upsertFileInTree(prev, filePath, "", language));
    setUploadJob({ filePath, language, content });
    appendTerminal(`$ codebona retype "${filePath}" (${content.length} chars)`, "command");
    appendActivity(`Uploaded & retyping ${filePath}`, "create", "A-to-Z retype");
  };

  // Retype an uploaded file from A to Z, key by key, through the
  // keyboard-automation layer. Human Mode on (default) types it like
  // a person; off applies it instantly. The final text is always
  // exactly the uploaded content.
  useEffect(() => {
    if (!uploadJob) return;
    const job = uploadJob;
    const controller = new AbortController();
    typingAbortControllerRef.current = controller;
    typingStopRef.current = false;
    typingPausedRef.current = false;
    setTypingRunState(humanModeRef.current ? "typing" : "idle");
    setAiEditingPath(job.filePath);

    const run = async () => {
      if (!humanModeRef.current) {
        setFiles((prev) =>
          upsertFileInTree(prev, job.filePath, job.content, job.language)
        );
      } else {
        const driver = getKeyboardDriver();
        await executeKeyboardScript(
          [...buildKeyboardScriptForText(job.content), { kind: "save" }],
          driver,
          {
            speed: typingSpeedRef.current,
            // Retyping the user's own file is not a coding
            // session: type it clean, with no deliberate slips.
            mistakes: false,
            signal: controller.signal,
            isPaused: () => typingPausedRef.current,
            onTypedText: (typedSoFar) => {
              setFiles((prev) =>
                upsertFileInTree(prev, job.filePath, typedSoFar, job.language)
              );
            },
            onStep: (step) => {
              // Log only the interesting keys, not every character.
              if (step.key === "Enter" || step.key === "Backspace" || step.key === "Ctrl+S") {
                setLastKeyboardAction(step.label);
              }
            },
          }
        );
        driver.save();
        bridgeRef.current?.sendKey("save");
      }
      if (controller.signal.aborted) {
        appendTerminal(`Typing stopped — partial ${job.filePath} kept.`, "info");
      } else {
        appendTerminal(`✓ Finished retyping ${job.filePath}`, "success");
        appendTypingActivity(`Finished retyping ${job.filePath}`, "Ctrl+S — Save");
        // Trailing save with the exact finished file.
        void saveWorkspaceNow({
          files: upsertFileInTree(
            sessionSnapshotRef.current.files,
            job.filePath,
            job.content,
            job.language
          ),
        });
      }
      setAiEditingPath(null);
      setTypingRunState("idle");
      setUploadJob(null);
    };

    run();
    return () => {
      controller.abort();
    };
  }, [uploadJob, saveWorkspaceNow, appendTypingActivity]);

  // Log exact completion message when session timer reaches 0.
  // Deferred to a microtask so the effect only schedules the update
  // instead of setting state synchronously during render.
  useEffect(() => {
    if (status !== "completed") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setAiEditingPath(null);
      setCurrentTaskTitle(
        "Coding session completed. Your selected coding time has ended."
      );
      appendTerminal(
        "✓ Coding session completed. Your selected coding time has ended.",
        "success"
      );
      appendActivity(
        "Coding session completed. Your selected coding time has ended.",
        "system"
      );
      // The session timer finished: this is a completed session,
      // not an interruption, so no resume offer afterwards.
      clearTypingResume();
      setResumeState(null);
      // If the timer ends mid-mistake, roll the file back to the
      // last correct prefix before the final save below — a slip
      // is never the finished result.
      rollbackOpenMistakeCycle();
      // Final save: the timer reaching zero used to leave the
      // server-side state stale for the same debounce reason.
      void saveWorkspaceNow();
      // Show what the session produced.
      openSessionSummary();
    });
    return () => {
      cancelled = true;
    };
  }, [status, saveWorkspaceNow, openSessionSummary, rollbackOpenMistakeCycle]);
  useEffect(() => {
    if (status !== "working") {
      // Clear the AI-editing highlight once typing stops; deferred so the
      // effect does not set state synchronously.
      const timer = setTimeout(() => setAiEditingPath(null), 0);
      return () => clearTimeout(timer);
    }

    const { agentMode: liveAgentMode, config: liveConfig, cycleCount: liveCycle, files: liveFiles, tasks: liveTasks } =
      sessionSnapshotRef.current;
    if (liveAgentMode === "live") {
      const collectPaths = (nodes: FileNode[]): string[] =>
        nodes.flatMap((n) =>
          n.type === "file" ? [n.path] : collectPaths(n.children ?? [])
        );

      const runLiveStep = async () => {
        if (liveInFlightRef.current) return;
        liveInFlightRef.current = true;
        try {
          const completed = liveTasks
            .filter((t) => t.status === "completed")
            .map((t) => t.title);
          const remaining = liveTasks
            .filter((t) => t.status !== "completed")
            .map((t) => t.title);

          const res = await fetch("/api/agent/step", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectDescription: liveConfig.task,
              filePaths: collectPaths(liveFiles),
              completedTasks: completed,
              remainingTasks: remaining,
              cycleCount: liveCycle,
            }),
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            appendTerminal(
              errData.error || `Live agent step failed (${res.status})`,
              "stderr"
            );
            return;
          }

          const { step } = await res.json();
          setCurrentTaskTitle(step.taskTitle);

          if (
            (step.action === "create" || step.action === "edit") &&
            step.filePath &&
            typeof step.content === "string"
          ) {
            setAiEditingPath(step.filePath);
            setSelectedPath(step.filePath);
            // Live mode used to paste the whole step instantly. In
            // Human Mode (default) it now types the step key by key
            // through the keyboard-automation layer, exactly like the
            // Demo/Library modes; with Human Mode off it still applies
            // instantly. Either way the final text is identical.
            if (!humanModeRef.current) {
              setFiles((prev) =>
                upsertFileInTree(
                  prev,
                  step.filePath,
                  step.content,
                  step.language || "typescript"
                )
              );
            } else {
              setTypingRunState("typing");
              const liveController = new AbortController();
              typingAbortControllerRef.current = liveController;
              typingStopRef.current = false;
              await executeKeyboardScript(
                [...buildKeyboardScriptForText(step.content), { kind: "save" }],
                getKeyboardDriver(),
                {
                  speed: typingSpeedRef.current,
                  signal: liveController.signal,
                  isPaused: () => typingPausedRef.current,
                  onTypedText: (typedSoFar) => {
                    setFiles((prev) =>
                      upsertFileInTree(
                        prev,
                        step.filePath,
                        typedSoFar,
                        step.language || "typescript"
                      )
                    );
                  },
                  onStep: (kbdStep) => {
                    if (
                      kbdStep.key === "Enter" ||
                      kbdStep.key === "Backspace" ||
                      kbdStep.key === "Ctrl+S"
                    ) {
                      setLastKeyboardAction(kbdStep.label);
                    }
                  },
                }
              );
              setTypingRunState("idle");
            }
            // Session stats for the end-of-session summary.
            setSessionStats((prev) => ({
              ...prev,
              filesDone: prev.filesDone + 1,
              charsTyped: prev.charsTyped + step.content.length,
            }));
            appendActivity(
              `${step.action === "create" ? "Created" : "Edited"} ${step.filePath}`,
              step.action === "create" ? "create" : "edit",
              step.taskTitle
            );
          } else if (step.action === "command" && step.command) {
            appendTerminal(`$ ${step.command}`, "command");
            const cmdRes = await fetch("/api/agent/command", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ command: step.command }),
            });
            const cmdData = await cmdRes.json();
            if (cmdData.stdout) appendTerminal(cmdData.stdout, "stdout");
            if (cmdData.stderr) appendTerminal(cmdData.stderr, "stderr");
            if (cmdData.error) appendTerminal(cmdData.error, "stderr");
            appendActivity(step.taskTitle, "command", step.command);
          }

          if (step.previewHtml) {
            setPreviewHtml(step.previewHtml);
          }

          setTasks((prev) => [
            ...prev.filter((t) => t.title !== step.taskTitle),
            {
              id: `live-${Date.now()}`,
              title: step.taskTitle,
              status: "completed",
              filePath: step.filePath,
            },
          ]);
          setAiEditingPath(null);
        } catch (err) {
          appendTerminal(
            err instanceof Error ? err.message : "Live agent error",
            "stderr"
          );
        } finally {
          // Save the step's result (or partial result) before the
          // next live step starts.
          void saveWorkspaceNow();
          liveInFlightRef.current = false;
        }
      };

      runLiveStep();
      const liveInterval = setInterval(runLiveStep, 6000);
      return () => clearInterval(liveInterval);
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tickDemo = () => {
      if (cancelled) return;
      const { steps } = planRef.current;
      const currentStep = steps[stepIndexRef.current];

      if (!currentStep) {
        // "Stop after current file" (off by default): when it is on,
        // the session ends cleanly here instead of auto-selecting
        // the next task and typing indefinitely.
        if (stopAfterCurrentFileRef.current) {
          setAiEditingPath(null);
          setCurrentTaskTitle("Stopped after current file");
          appendTerminal("✓ Stopped after the current file, as requested.", "success");
          appendActivity("Stopped after current file", "system");
          flushSaveSoon();
          stopSessionRef.current();
          return;
        }
        // Automatically select the next unused coding task while the coding timer is active
        let nextAuto = pickNextLibraryTask(completedTaskIdsRef.current);
        if (!nextAuto) {
          // Every library task has been done once: start a new cycle
          // (marked clearly) and pick from the full library again,
          // instead of silently repeating a task.
          const nextCycle = taskCycleRef.current + 1;
          taskCycleRef.current = nextCycle;
          setTaskCycle(nextCycle);
          completedTaskIdsRef.current = [];
          setCompletedTaskIds([]);
          void resetTaskCycle();
          appendTerminal(
            `↻ Starting task cycle ${nextCycle} — all library tasks are complete.`,
            "info"
          );
          appendActivity(
            `Starting task cycle ${nextCycle}`,
            "system",
            "Every library task has been done once"
          );
          nextAuto = pickNextLibraryTask([]);
        }
        if (!nextAuto) {
          // No usable recipes at all.
          setAiEditingPath(null);
          setCurrentTaskTitle("All tasks completed");
          appendTerminal("✓ All planned coding tasks completed.", "success");
          appendActivity("Completed all planned coding tasks", "system");
          return;
        }
        const nextSteps = findLibrarySteps(
          nextAuto.taskDescription,
          codingLengthRef.current
        );

        if (nextSteps.length > 0) {
          const newSteps = nextSteps.map((m) => ({
            id: `${m.id}-${Date.now()}`,
            taskTitle: `${m.title} (${m.filePath})`,
            action: "create" as const,
            filePath: m.filePath,
            language: m.language,
            code: m.content,
            recipeId: m.recipeId,
          }));
          planRef.current.steps.push(...newSteps);
          setTasks((prev) => [
            ...prev,
            ...newSteps.map((s) => ({
              id: s.id,
              title: s.taskTitle,
              status: "pending" as const,
              filePath: s.filePath,
            })),
          ]);
          appendTerminal(`→ Auto-selected next task: ${nextAuto.title}`, "info");
          appendActivity(`Auto-selected next task: ${nextAuto.title}`, "system");
          timeoutId = setTimeout(tickDemo, 400);
          return;
        }

        setAiEditingPath(null);
        setCurrentTaskTitle("All tasks completed");
        appendTerminal("✓ All planned coding tasks completed.", "success");
        appendActivity("Completed all planned coding tasks", "system");
        return;
      }

      // Mark current task in_progress
      setCurrentTaskTitle(currentStep.taskTitle);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === currentStep.id && t.status === "pending"
            ? { ...t, status: "in_progress" }
            : t
        )
      );

      if (currentStep.filePath && currentStep.code) {
        const fullCode = currentStep.code;

        // Human Mode (default): consume one planned typing event —
        // a character, or a Backspace fixing a typo — per tick. The
        // plan is built once per file, so Pause / Stop never lose
        // the typist's place, and the finished text is exactly
        // `fullCode`. Human Mode off: apply the whole file instantly,
        // as the app did before.
        let partialCode: string;
        let delayMs = 0;
        let isDone = false;
        if (!humanModeRef.current) {
          partialCode = fullCode;
          isDone = true;
        } else {
          if (
            typingPlanRef.current === null ||
            typingPlanStepIdRef.current !== currentStep.id
          ) {
            typingPlanRef.current = planHumanTyping(
              fullCode,
              typingSpeedRef.current,
              { mistakes: humanErrorsEnabledRef.current }
            );
            typingPlanStepIdRef.current = currentStep.id;
            typingEventIndexRef.current = 0;
            typedSoFarRef.current = "";
            // First keystroke of this file starts now — the
            // measured time for the Task Library ("Took …").
            stepStartedAtRef.current = Date.now();
          }
          if (typingPausedRef.current) {
            timeoutId = setTimeout(tickDemo, 200);
            return;
          }
          if (typingStopRef.current) return;

          const plan = typingPlanRef.current;
          const event = plan[typingEventIndexRef.current];
          if (!event) {
            partialCode = fullCode;
            isDone = true;
          } else {
            const isFirstEvent = typingEventIndexRef.current === 0;
            typedSoFarRef.current = applyHumanTypingEvent(
              typedSoFarRef.current,
              event
            );
            // Deliberate mistake cycle tracking (see humanTyping.ts):
            // a tagged event opens the cycle — the file holds wrong
            // content until it closes, which is why saves roll it
            // back (see saveWorkspaceNow). The first untagged event
            // after it closes it (the wrong content is gone by
            // then — the retype has begun). A missing-closer event
            // closes its own cycle: the character itself is the
            // fix. Closing a cycle counts it for the smoke-test
            // handle and logs one summary line.
            if (event.mistake) {
              if (!mistakeCycleRef.current) {
                mistakeCycleRef.current = event.mistake;
              }
              if (event.mistake.kind === "missing-closer") {
                completeMistakeCycle(currentStep.filePath);
              }
            } else if (mistakeCycleRef.current) {
              completeMistakeCycle(currentStep.filePath);
            }
            partialCode = typedSoFarRef.current;
            typingEventIndexRef.current += 1;
            delayMs = event.delayMs;
            isDone = typingEventIndexRef.current >= plan.length;

            const driver = getKeyboardDriver();
            if (isFirstEvent) {
              bridgeRef.current?.sendOpen(currentStep.filePath);
              driver.focus();
              setTypingRunState("typing");
            }
            // First event of a file: do NOT send the keystroke
            // through the driver. The driver types into the
            // editor's CURRENT model, and at a file boundary the
            // editor still shows the previous file — React has
            // not re-rendered with the new selected file yet — so
            // the first character would be inserted into the
            // previous file's model and written back as a manual
            // edit (observed in the smoke test: every completed
            // file gained exactly the next file's first character
            // — README.md ended with ".", the first character of
            // the next file's ".container {"). The character
            // still appears: the state update above drives the
            // sync effect, which applies it to the correct model
            // with the AI-edit guard set. From the second event
            // on, the model has switched (the render flushes
            // before the next tick), so driver keystrokes are
            // safe again.
            if (event.kind === "char") {
              bridgeRef.current?.sendType(event.char);
              if (!isFirstEvent) {
                driver.typeChar(event.char);
              }
              if (event.char === "\n") setLastKeyboardAction("Enter");
            } else {
              if (!isFirstEvent) {
                driver.backspace();
              }
              setLastKeyboardAction("Backspace — fix typo");
              // Mistake-cycle backspaces are not logged one by
              // one — the cycle completion logs a single summary
              // line instead (see completeMistakeCycle).
              if (!event.mistake) {
                appendTypingActivity(
                  "Backspace — fixed a typo",
                  currentStep.filePath
                );
              }
            }
            const cursorLines = partialCode.split("\n");
            if (!isFirstEvent) {
              driver.moveCursor(
                cursorLines.length,
                (cursorLines[cursorLines.length - 1]?.length ?? 0) + 1
              );
            }
          }
        }

        setAiEditingPath(currentStep.filePath);
        setSelectedPath(currentStep.filePath);
        setFiles((prev) =>
          upsertFileInTree(
            prev,
            currentStep.filePath!,
            partialCode,
            currentStep.language ?? "typescript"
          )
        );

        charIndexRef.current = partialCode.length;
        // Keep-alive resume state, throttled (at most every 2s):
        // a reload now offers to continue from this exact point.
        persistTypingResumeThrottledRef.current();

        if (isDone) {
          // A cycle still open here (only possible if the plan
          // ended on tagged backspaces) is finished with the
          // file: the correction already landed, so count it.
          if (mistakeCycleRef.current) {
            completeMistakeCycle(currentStep.filePath);
          }
          // Finished typing this file — Ctrl+S, like a user would.
          if (humanModeRef.current) {
            getKeyboardDriver().save();
            bridgeRef.current?.sendKey("save");
            setTypingRunState("idle");
            typingPlanRef.current = null;
            typingPlanStepIdRef.current = null;
            typedSoFarRef.current = "";
            appendTypingActivity(
              "Ctrl+S — Save",
              currentStep.filePath
            );
          }
          if (currentStep.previewHtml) {
            setPreviewHtml(currentStep.previewHtml);
          }
          // Persist actual file to .codebona-workspace/default on disk
          fetch("/api/agent/library", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filePath: currentStep.filePath,
              content: fullCode,
            }),
          }).catch(() => {});

          if (localDirHandleRef.current) {
            writeFileToLocalFolder(
              localDirHandleRef.current,
              currentStep.filePath,
              fullCode
            ).catch(() => {});
          }

          appendActivity(
            `${currentStep.action === "create" ? "Created" : "Updated"} ${currentStep.filePath}`,
            currentStep.action === "create" ? "create" : "edit",
            currentStep.taskTitle
          );
          // Record library tasks as done so the agent never picks
          // the same task twice in a cycle (persisted server-side).
          // Only when this is the LAST step for that recipe: in
          // Full mode a task has several files, and marking it done
          // after the first file would let it be picked again while
          // its remaining files were never typed.
          // Session stats for the end-of-session summary: this
          // file finished typing, exactly `fullCode` long.
          setSessionStats((prev) => ({
            ...prev,
            filesDone: prev.filesDone + 1,
            charsTyped: prev.charsTyped + fullCode.length,
          }));
          // Measured time for this file ("Took …" in the Task
          // Library): wall-clock from its first keystroke,
          // including any pauses or breaks mid-file. Only when
          // Human Mode typed it in this session from the start
          // (stepStartedAtRef is null for resumed files) and the
          // step belongs to a library recipe.
          if (
            humanModeRef.current &&
            currentStep.recipeId &&
            stepStartedAtRef.current !== null
          ) {
            setActualTimes(
              recordActualTime(
                currentStep.recipeId,
                currentStep.filePath,
                (Date.now() - stepStartedAtRef.current) / 1000,
                fullCode.length,
                typingSpeedRef.current,
                codingLengthRef.current
              )
            );
            stepStartedAtRef.current = null;
          }
          if (
            currentStep.recipeId &&
            isLastStepForRecipeId(
              planRef.current.steps,
              stepIndexRef.current,
              currentStep.recipeId
            )
          ) {
            recordCompletedTask(currentStep.recipeId);
          }
          setTasks((prev) =>
            prev.map((t) =>
              t.id === currentStep.id ? { ...t, status: "completed" } : t
            )
          );
          setAiEditingPath(null);
          // Trailing save on file completion, with the exact finished
          // file (the state snapshot may still lag one tick behind).
          void saveWorkspaceNow({
            files: upsertFileInTree(
              sessionSnapshotRef.current.files,
              currentStep.filePath,
              fullCode,
              currentStep.language ?? "typescript"
            ),
          });
          // Second flush a moment later so the saved activities also
          // include the "Created …" entry appended above.
          window.setTimeout(() => void saveWorkspaceNow(), 300);
          // This file is done: its resume state is stale now (the
          // next file has not started typing yet). The next file
          // re-saves a fresh resume state as it types.
          clearTypingResume();
          setResumeState(null);
          // "Stop after current file": stop cleanly now that this
          // file is complete and saved, instead of scheduling the
          // next file. Default off, so existing behaviour is
          // preserved unless the user turns it on.
          if (stopAfterCurrentFileRef.current) {
            setCurrentTaskTitle("Stopped after current file");
            appendTerminal(
              "✓ Stopped after the current file, as requested.",
              "success"
            );
            appendActivity(
              "Stopped after current file",
              "system",
              currentStep.filePath
            );
            stopSessionRef.current();
            return;
          }
          stepIndexRef.current += 1;
          charIndexRef.current = 0;
          timeoutId = setTimeout(tickDemo, 450);
          return;
        }

        timeoutId = setTimeout(tickDemo, delayMs);
      } else if (currentStep.command) {
        appendTerminal(`$ ${currentStep.command}`, "command");
        currentStep.commandOutput?.forEach((line) => {
          appendTerminal(line, line.startsWith("✓") ? "success" : "stdout");
        });
        appendActivity(
          currentStep.taskTitle,
          currentStep.action === "test" ? "test" : "command",
          currentStep.command
        );
        setTasks((prev) =>
          prev.map((t) =>
            t.id === currentStep.id ? { ...t, status: "completed" } : t
          )
        );
        stepIndexRef.current += 1;
        charIndexRef.current = 0;
        timeoutId = setTimeout(tickDemo, 700);
      }
    };

    timeoutId = setTimeout(tickDemo, 150);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [status, saveWorkspaceNow, flushSaveSoon, recordCompletedTask, appendTypingActivity, completeMistakeCycle]);

  const activeFile = useMemo(
    () => findFileByPath(files, selectedPath),
    [files, selectedPath]
  );

  // ---- Live progress ---------------------------------------------
  // Derived from the typing plan + the files state (which updates
  // on every keystroke, so this recomputes as typing progresses):
  // current step, characters typed / total, ETA at the current
  // human-typing speed, and the next queued steps. Live mode has
  // no planned total, so it shows characters typed and an
  // indeterminate bar instead of a percentage.
  const liveProgress: LiveProgress | null = useMemo(() => {
    if (status !== "working" && status !== "break" && status !== "paused") {
      return null;
    }
    const paused = typingRunState === "paused" || status === "paused";
    if (agentMode === "live") {
      if (!currentTaskTitle) return null;
      const file = aiEditingPath
        ? findFileByPath(files, aiEditingPath)
        : null;
      return {
        mode: "Live",
        stepTitle: currentTaskTitle,
        filePath: aiEditingPath,
        stepIndex: null,
        totalSteps: null,
        typedChars: file?.content?.length ?? 0,
        totalChars: null,
        stepPercent: null,
        etaSeconds: 0,
        queue: tasks
          .filter((t) => t.status === "pending")
          .slice(0, 3)
          .map((t) => t.title),
        paused,
        onBreak: status === "break",
      };
    }
    const steps = planRef.current.steps;
    const step = steps[stepIndexRef.current];
    if (!step) return null;
    const total = step.code?.length ?? 0;
    const file = step.filePath
      ? findFileByPath(files, step.filePath)
      : null;
    const typed =
      typingRunState === "typing" && typedSoFarRef.current.length > 0
        ? typedSoFarRef.current.length
        : file?.content?.length ?? 0;
    return {
      mode: agentMode === "demo" ? "Demo" : "Library",
      stepTitle: step.taskTitle,
      filePath: step.filePath ?? null,
      stepIndex: stepIndexRef.current + 1,
      totalSteps: steps.length,
      typedChars: typed,
      totalChars: total,
      stepPercent:
        total > 0 ? Math.min(100, (typed / total) * 100) : 0,
      etaSeconds: estimateSecondsRemaining(
        Math.max(0, total - typed),
        typingSpeed,
        humanModeEnabled
      ),
      queue: steps
        .slice(stepIndexRef.current + 1, stepIndexRef.current + 4)
        .map((s) => s.taskTitle),
      paused,
      onBreak: status === "break",
    };
  }, [
    status,
    typingRunState,
    agentMode,
    currentTaskTitle,
    aiEditingPath,
    files,
    tasks,
    typingSpeed,
    humanModeEnabled,
  ]);

  // Files changed since the workspace was loaded (Source Control
  // panel + its badge source). A session diff, not git status.
  const sourceControlChanges = useMemo(() => {
    if (!baselineFiles) return [];
    return computeChangesFromTrees(baselineFiles, files);
  }, [baselineFiles, files]);

  // Flat file list for the quick switcher (Ctrl/Cmd+P).
  const searchableFiles: SearchableFile[] = useMemo(() => {
    const out: SearchableFile[] = [];
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        if (n.type === "file") {
          out.push({ path: n.path, language: n.language ?? "typescript" });
        }
        if (n.children) walk(n.children);
      }
    };
    walk(files);
    return out;
  }, [files]);

  // Global productivity shortcuts. Registered in the CAPTURE phase
  // on window, so they run before Monaco's own keybinding handler:
  // Monaco swallows Ctrl+K as a chord prefix and the old bubble-phase
  // listener never saw it while the editor was focused, and the old
  // "bail out inside the editor" guard made Ctrl+P / Ctrl+Shift+F /
  // Ctrl+F and friends dead keys exactly where an IDE user presses
  // them. These shortcuts never type characters, so they fire from
  // the editor too. The guard survives only where it must: undo/redo
  // (Monaco owns its own undo stack — hijacking Ctrl+Z inside the
  // editor would double-undo) and "?" (typing a question mark in an
  // input must not open help).
  useEffect(() => {
    const isEditableTarget = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || typeof el.closest !== "function") return false;
      return !!el.closest(
        "input, textarea, select, [contenteditable='true'], .monaco-editor"
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      // Save is non-destructive, so it fires even inside the editor
      // or an input (and prevents the browser's save dialog).
      // Ctrl+Shift+S is the same single workspace save (save-all).
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flushSaveSoon();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Stop the event here: Monaco treats Ctrl+K as a chord
        // prefix and would sit waiting for a second key, swallowing
        // the next keystroke typed back in the editor.
        e.stopPropagation();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setFileSearchOpen(true);
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        showSidebarView("search");
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        showSidebarView("explorer");
        return;
      }
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        const next = !sidebarOpenRef.current;
        setSidebarOpen(next);
        if (next) setShowPanels(true);
        return;
      }
      if (mod && e.key === "`") {
        e.preventDefault();
        setBottomTab("terminal");
        setShowTerminal((v) => !v);
        return;
      }
      if (mod && e.key.toLowerCase() === "f") {
        e.preventDefault();
        editorRef.current?.trigger?.("codebona", "actions.find");
        return;
      }
      if (mod && e.key.toLowerCase() === "h") {
        e.preventDefault();
        editorRef.current?.trigger?.(
          "codebona",
          "editor.action.startFindReplaceAction"
        );
        return;
      }
      if (mod && e.key.toLowerCase() === "g") {
        e.preventDefault();
        goToLinePrompt();
        return;
      }
      // Undo/redo only when NOT in the editor: inside Monaco the
      // editor handles its own keys (the isEditableTarget guard
      // covers .monaco-editor).
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (isEditableTarget(e)) return;
        e.preventDefault();
        editorRef.current?.trigger?.("codebona", "undo");
        return;
      }
      if (
        (mod && e.key.toLowerCase() === "y") ||
        (mod && e.shiftKey && e.key.toLowerCase() === "z")
      ) {
        if (isEditableTarget(e)) return;
        e.preventDefault();
        editorRef.current?.trigger?.("codebona", "redo");
        return;
      }
      if (mod && e.key === "/") {
        e.preventDefault();
        editorRef.current?.trigger?.(
          "codebona",
          "editor.action.commentLine"
        );
        return;
      }
      if (e.key === "F11") {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void document.documentElement
            .requestFullscreen()
            .catch(() => {});
        }
        return;
      }
      if (e.key === "?" && !mod && !e.altKey) {
        if (isEditableTarget(e)) return;
        setHelpOpen(true);
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setFileSearchOpen(false);
        setHelpOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
    // Handlers above are reached through refs / stable setState, so
    // this listener is registered once and never restarts typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Command palette actions, built from the live session state.
  // A plain array (not useMemo): the handlers it closes over are
  // plain functions recreated each render, and memoising on them
  // would only produce exhaustive-deps warnings.
  const paletteCommands: PaletteCommand[] = (() => {
    const sessionActive =
      status === "working" || status === "break" || status === "paused";
    const cmds: PaletteCommand[] = [];
    if (!sessionActive) {
      cmds.push({
        id: "start",
        label: "Start coding session…",
        group: "Session",
        run: () => setIsConfigOpen(true),
      });
    } else {
      if (status === "paused") {
        cmds.push({
          id: "resume-session",
          label: "Resume session",
          group: "Session",
          run: handleResumeSession,
        });
      } else {
        cmds.push({
          id: "pause-session",
          label: "Pause session",
          group: "Session",
          run: handlePauseSession,
        });
      }
      cmds.push({
        id: "stop-session",
        label: "Stop session",
        group: "Session",
        run: handleStopSession,
      });
    }
    if (typingRunState === "typing") {
      cmds.push({
        id: "pause-typing",
        label: "Pause typing",
        group: "Typing",
        run: handlePauseTyping,
      });
    }
    if (typingRunState === "paused") {
      cmds.push({
        id: "resume-typing",
        label: "Resume typing",
        group: "Typing",
        run: handleResumeTyping,
      });
    }
    if (typingRunState !== "idle") {
      cmds.push({
        id: "stop-typing",
        label: "Stop typing this file",
        group: "Typing",
        run: handleStopTyping,
      });
    }
    (["slow", "normal", "fast"] as TypingSpeed[]).forEach((s) => {
      cmds.push({
        id: `speed-${s}`,
        label: `Typing speed: ${s === "slow" ? "Slow" : s === "normal" ? "Normal" : "Fast"}${
          typingSpeed === s ? " (current)" : ""
        }`,
        group: "Typing",
        run: () => setTypingSpeed(s),
      });
    });
    cmds.push({
      id: "toggle-human",
      label: `Turn Human Mode ${humanModeEnabled ? "off" : "on"}`,
      group: "Typing",
      run: () => handleToggleHumanMode(!humanModeEnabled),
    });
    cmds.push({
      id: "toggle-display",
      label: `Typing indicators: show ${typingDisplay === "visible" ? "hidden" : "shown"}`,
      group: "Typing",
      run: () =>
        handleToggleTypingDisplay(
          typingDisplay === "visible" ? "invisible" : "visible"
        ),
    });
    cmds.push({
      id: "toggle-codeonly",
      label: codeOnlyMode
        ? "Turn code-only mode off"
        : "Turn code-only mode on",
      group: "View",
      run: () => {
        const next = !codeOnlyMode;
        setCodeOnlyMode(next);
        codeOnlyModeRef.current = next;
      },
    });
    cmds.push({
      id: "toggle-panels",
      label: `${showPanels ? "Hide" : "Show"} side panels`,
      group: "View",
      run: () => setShowPanels((v) => !v),
    });
    cmds.push({
      id: "toggle-focus",
      label: `${isEditorFocused ? "Exit" : "Enter"} focus mode`,
      group: "View",
      run: () => setIsEditorFocused((v) => !v),
    });
    cmds.push({
      id: "file-search",
      label: "Search files…",
      group: "Go to",
      hint: "Ctrl P",
      run: () => setFileSearchOpen(true),
    });
    cmds.push({
      id: "shortcuts",
      label: "Keyboard shortcuts",
      group: "Go to",
      hint: "?",
      run: () => setHelpOpen(true),
    });
    return cmds;
  })();

  // Menu actions with no real handler render visibly disabled
  // instead of looking clickable and doing nothing. Selection
  // actions: no multi-cursor/selection API is wired in Phase 1.
  // Appearance / Documentation / About: no real destination exists
  // (no docs page or about modal is invented). Edit actions are
  // disabled until the editor has mounted.
  const menuDisabledActions: MenuActionId[] = [
    "selection.select-line",
    "selection.expand-selection",
    "selection.shrink-selection",
    "selection.add-cursor-below",
    "selection.add-cursor-above",
    "view.appearance",
    "help.documentation",
    "help.about",
    ...(!editorMounted
      ? ([
          "edit.undo",
          "edit.redo",
          "edit.find",
          "edit.replace",
          "edit.select-all",
        ] as MenuActionId[])
      : []),
  ];

  // Code-only mode is active while a session is coding and the
  // fullscreen code view is open: the normal workspace chrome
  // (TopBar, panels, terminal, editor header, status bar) is not
  // rendered at all, so the visible screen — and the DOM — holds
  // only code. Esc closes the fullscreen view and brings it back.
  const codeOnlyActive = isCodingModeOpen && codeOnlyMode;

  return (
    <div className="h-screen w-full flex flex-col bg-[#07070b] text-zinc-100 overflow-hidden">
      {!codeOnlyActive && (
      <>
      <TopBar
        agentMode={agentMode}
        status={status}
        remainingTotalSeconds={remainingTotalSeconds}
        remainingWorkSeconds={remainingWorkSeconds}
        remainingBreakSeconds={remainingBreakSeconds}
        progressPercent={progressPercent}
        localFolderName={localFolderName}
        onConnectLocalFolder={handleConnectLocalFolder}
        bridgeConnected={bridgeConnected}
        onToggleBridge={handleToggleBridge}
        showTerminal={showTerminal}
        onToggleTerminal={() => setShowTerminal((v) => !v)}
          showPanels={showPanels}
          onTogglePanels={() => setShowPanels((v) => !v)}
          userEmail={userEmail}
          userRole={userRole}
          saveStatus={saveStatus}
          lastSavedAt={lastSavedAt}
          onLogout={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            router.push("/login");
          }}
          onOpenConfig={() => setIsConfigOpen(true)}
        onPause={handlePauseSession}
        onResume={handleResumeSession}
        onStop={handleStopSession}
        isDesktop={inTauri}
        alwaysOnTop={alwaysOnTop}
        onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
        keepAliveEnabled={keepAliveEnabled}
        keepAliveState={keepAliveState}
        lastHeartbeatAt={lastHeartbeatAt}
        keepAliveNowMs={keepAliveNowMs}
      />

      {/* VS Code-style menu bar (below TopBar, normal workspace
          only, desktop only — mobile keeps its tab switcher). Every
          action is wired in handleMenuAction or listed in
          menuDisabledActions above; nothing here is a dead click. */}
      <div className="hidden lg:block shrink-0">
        <MenuBar onAction={handleMenuAction} disabledActions={menuDisabledActions} />
      </div>

      {/* Live progress — normal workspace only, never in code-only
          mode (this whole fragment is not rendered there): current
          step, characters typed / total, ETA at the current speed,
          and the queued steps. */}
      {liveProgress && <LiveProgressBar progress={liveProgress} />}

      {/* Desktop app update available — normal workspace only,
          desktop only. The updater feed is GitHub Releases; the
          banner only appears when a newer signed version exists. */}
      {appUpdate && (
        <div
          role="alert"
          className="mx-3 mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-sky-100">
            <strong>CodeBona AI {appUpdate.version} is available.</strong>{" "}
            You are running an older desktop version.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => {
                setInstallingUpdate(true);
                void installAppUpdate().then((ok) => {
                  if (ok) setAppUpdate(null);
                  else setInstallingUpdate(false);
                });
              }}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer disabled:opacity-50"
            >
              {installingUpdate ? "Installing…" : "Download & install"}
            </button>
            <button
              type="button"
              onClick={() => setAppUpdate(null)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Resume an interrupted session — shown in the normal
          workspace only (never in code-only mode, where no words
          are on screen), and only while idle: a reload / tab close
          / network drop mid-file leaves a resume state behind, and
          this offers to continue exactly where typing stopped —
          no text lost, nothing retyped. */}
      {resumeState && status === "idle" && (
        <div
          role="alert"
          className="mx-3 mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-emerald-100">
            <strong>Coding was interrupted.</strong>{" "}
            {resumeState.filePath} —{" "}
            {resumeState.typedLength.toLocaleString()} characters were
            already typed. Resume from exactly where it stopped?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleResumeInterrupted()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
            >
              Resume coding
            </button>
            <button
              type="button"
              onClick={handleDiscardResume}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Mobile Panel Switcher */}
      <div className="lg:hidden flex border-b border-zinc-800 bg-[#0b0c12]">
        {[
          { id: "explorer", label: "Files", icon: FolderTree },
          { id: "editor", label: "Editor", icon: Code2 },
          { id: "activity", label: "AI & Preview", icon: Activity },
          { id: "terminal", label: "Terminal", icon: TerminalIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setMobileTab(
                  tab.id as "explorer" | "editor" | "activity" | "terminal"
                )
              }
              className={`flex-1 py-2 flex items-center justify-center gap-1.5 text-xs font-medium border-b-2 transition ${
                active
                  ? "border-cyan-400 text-cyan-300 bg-zinc-900/50"
                  : "border-transparent text-zinc-400"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main IDE Workspace — desktop grid columns come from the
          plain-CSS .ide-main-grid classes in globals.css (see the
          comment there): the Tailwind arbitrary values used here
          before were silently missing from the production CSS, which
          stacked the three columns as rows and collapsed the editor
          to ~0px tall. */}
      <main
        className={`flex-1 min-h-0 flex flex-col ${
          !showPanels || isEditorFocused
            ? "ide-main-grid--panels-hidden"
            : sidebarOpen
              ? "ide-main-grid"
              : "ide-main-grid--no-sidebar"
        }`}
      >
        {/* Left: ActivityBar (48px) + sidebar panel (explorer /
            search / source control / run & debug / extensions /
            settings). Normal workspace only; hidden when panels are
            off or the editor is focused, exactly like the old
            explorer column. On mobile the panel shows under the
            "Files" tab. */}
        {showPanels && !isEditorFocused && (
          <div
            className={`${
              mobileTab === "explorer" ? "flex min-h-0 flex-1" : "hidden"
            } lg:flex lg:min-h-0`}
          >
            <ActivityBar
              activeView={activeView}
              onSelect={handleActivitySelect}
              isSessionActive={sessionActive}
              onOpenAccounts={() => {
                if (userRole === "admin") router.push("/admin");
                else router.push("/login");
              }}
              onOpenSettings={() => showSidebarView("settings")}
              onOpenRunDebug={() => {
                setShowTerminal(true);
                setBottomTab("terminal");
              }}
            />
            {sidebarOpen && (
              <div className="min-w-0 flex-1 lg:w-[240px] lg:flex-none">
                {activeView === "explorer" && (
                  <FileExplorer
                    files={files}
                    selectedPath={selectedPath}
                    aiEditingPath={aiEditingPath}
                    onSelectFile={(path) => {
                      openFileInTab(path);
                      setMobileTab("editor");
                    }}
                    onOpenFile={(path) => {
                      openFileInTab(path);
                      setMobileTab("editor");
                    }}
                    dirtyPaths={dirtyPaths}
                    onCreateFile={handleCreateFile}
                    onCreateFolder={handleCreateFolder}
                    onRename={handleRename}
                    onDelete={handleDelete}
                  />
                )}
                {activeView === "search" && (
                  <SearchPanel
                    files={files}
                    onOpenResult={(path, line) => revealLine(path, line)}
                    onReplace={handleReplaceOne}
                    onReplaceAll={handleReplaceAll}
                  />
                )}
                {activeView === "source-control" && (
                  <SourceControlPanel
                    changes={sourceControlChanges}
                    files={files}
                    previousFiles={baselineFiles ?? files}
                    onOpenFile={(path) => openFileInTab(path)}
                    onRefresh={handleRefreshSourceControl}
                    gitAvailable={false}
                  />
                )}
                {activeView === "run-debug" && (
                  <RunDebugPanel
                    onRunTests={() => void runAgentCommand("npm test")}
                    onBuildProject={() =>
                      void runAgentCommand("npm run build")
                    }
                    onTypeCheck={() =>
                      void runAgentCommand("npx tsc --noEmit")
                    }
                    commandBusy={commandBusy}
                    outputLines={outputLines}
                    isSessionActive={sessionActive}
                  />
                )}
                {activeView === "extensions" && (
                  <ExtensionsPanel
                    vscodeBridgeStatus={
                      bridgeConnected ? "connected" : "disconnected"
                    }
                    isDesktop={inTauri}
                    localFolderName={localFolderName}
                    onToggleBridge={handleToggleBridge}
                    onOpenShortcuts={() => setHelpOpen(true)}
                    onConnectLocalFolder={handleConnectLocalFolder}
                  />
                )}
                {activeView === "settings" && (
                  <SettingsPanel
                    settings={editorSettings}
                    onChange={setEditorSettings}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Center: Code Editor + Resizable Bottom Terminal */}
        <div
          className={`${
            !showPanels ||
            isEditorFocused ||
            mobileTab === "editor" ||
            mobileTab === "terminal"
              ? "flex-1 min-h-0 flex flex-col"
              : "hidden"
          } lg:flex lg:flex-col lg:min-h-0`}
        >
          {/* Editor tabs + breadcrumbs, above the editor. */}
          <div className="shrink-0">
            <EditorTabs
              openTabs={openTabs}
              activePath={selectedPath}
              dirtyPaths={dirtyPaths}
              onSelect={(path) => openFileInTab(path)}
              onClose={closeTab}
              onCloseOthers={closeOtherTabs}
              onCloseAll={closeAllTabs}
              onReorder={reorderTabs}
              aiEditingPath={aiEditingPath}
              typingDisplay={typingDisplay}
            />
          </div>
          <div className="hidden shrink-0 lg:block">
            <Breadcrumbs
              path={selectedPath}
              language={activeFile?.language ?? "typescript"}
              onNavigate={(dirPath) => {
                const first = searchableFiles.find((f) =>
                  f.path.startsWith(`${dirPath}/`)
                );
                if (first) openFileInTab(first.path);
                showSidebarView("explorer");
              }}
              onSelectFile={(path) => openFileInTab(path)}
              onGoToLine={(line) => revealLine(selectedPath, line)}
              onGoToDefinition={() => {
                editorRef.current?.trigger?.(
                  "codebona",
                  "editor.action.revealDefinition"
                );
              }}
            />
          </div>
          <div
            className={`${
              showPanels && !isEditorFocused && mobileTab === "terminal"
                ? "hidden lg:block"
                : "flex-1"
            } lg:flex-1 min-h-0`}
          >
            <CodeEditorPanel
              filePath={activeFile?.path ?? selectedPath}
              language={activeFile?.language ?? "typescript"}
              content={activeFile?.content ?? ""}
              isAiEditing={aiEditingPath === selectedPath}
              typingSpeed={typingSpeed}
              onChangeTypingSpeed={setTypingSpeed}
              onUploadFile={handleUploadFile}
              isFocused={isEditorFocused}
              onToggleFocus={() => setIsEditorFocused((v) => !v)}
              humanModeEnabled={humanModeEnabled}
              onToggleHumanMode={handleToggleHumanMode}
              typingDisplay={typingDisplay}
              onToggleTypingDisplay={handleToggleTypingDisplay}
              stopAfterCurrentFile={stopAfterCurrentFile}
              onToggleStopAfterCurrentFile={handleToggleStopAfterCurrentFile}
              typingRunState={typingRunState}
              onPauseTyping={handlePauseTyping}
              onResumeTyping={handleResumeTyping}
              onStopTyping={handleStopTyping}
              lastKeyboardAction={lastKeyboardAction}
              codeOnlyMode={codeOnlyMode}
              isSessionActive={
                status === "working" || status === "break" || status === "paused"
              }
              codeOnlyActive={codeOnlyActive}
              onEnterCodeOnly={() => setIsCodingModeOpen(true)}
              // Residual risk (Agent 1): the keyboard driver can leak
              // one char into another tab if the user switches tabs
              // mid-tick. aiWritingPath keeps the editor read-only
              // for every file except the one being typed, and while
              // a run is active on any file the other tabs stay
              // read-only via the same prop; a mid-tick switch can
              // still land one driver keystroke in the newly shown
              // tab. Manual edits go through onManualEdit only.
              aiWritingPath={aiEditingPath}
              onManualEdit={handleManualEdit}
              onCursorChange={(info: CursorInfo) => {
                setCursorPos({ line: info.line, column: info.column });
              }}
              settings={editorSettings}
              onEditorMount={(editor) => {
                setEditorMounted(true);
                editorRef.current = editor;
                keyboardDriverInstanceRef.current = createKeyboardDriver(
                  keyboardDriverRef.current,
                  editor
                );
                keyboardDriverInstanceIdRef.current =
                  keyboardDriverRef.current;
                keyboardDriverInstanceEditorRef.current = editor;
              }}
            />
          </div>
          {showTerminal && !isEditorFocused && (
            <div
              className={`${
                mobileTab === "terminal" ? "block min-h-0" : "hidden lg:block"
              } shrink-0`}
            >
              <BottomPanel
                activeTab={bottomTab}
                onTabChange={setBottomTab}
                height={terminalHeight}
                onHeightChange={setTerminalHeight}
                onClose={() => setShowTerminal(false)}
                terminalLines={terminalLines}
                onCommand={handleTerminalCommand}
                commandBusy={commandBusy}
                // No Monaco-markers source is wired (editorRef is a
                // MonacoLikeEditor without getModelMarkers), so the
                // Problems tab honestly shows "No problems detected".
                problems={[]}
                onOpenProblem={(path, line) => revealLine(path, line)}
                outputLines={outputLines}
                debugLines={debugLines}
                onClearTab={handleClearBottomTab}
              />
            </div>
          )}
        </div>

        {/* Right: AI Activity & Website Preview */}
        {showPanels && !isEditorFocused && (
          <div
            className={`${
              mobileTab === "activity" ? "flex-1 min-h-0" : "hidden"
            } lg:block lg:min-h-0`}
          >
            <RightPanel
              agentMode={agentMode}
              status={status}
              currentTaskTitle={currentTaskTitle}
              tasks={tasks}
              activities={activities}
              previewHtml={previewHtml}
              libraryTasks={libraryTasks}
              taskCycle={taskCycle}
              typingSpeed={typingSpeed}
              humanMode={humanModeEnabled}
              codingLength={codingLength}
              actualTimes={actualTimes}
            />
          </div>
        )}
      </main>

      {/* Status bar — very bottom of the normal workspace, inside
          the code-only gate. No problems count: no real
          Monaco-markers source is wired, so that segment stays
          hidden rather than showing a fabricated 0. Encoding /
          line ending are the chosen defaults (UTF-8 / LF), not
          per-file detection. */}
      <StatusBar
        filePath={selectedPath || undefined}
        language={activeFile?.language ?? "typescript"}
        line={cursorPos.line}
        column={cursorPos.column}
        tabSize={editorSettings.tabSize}
        encoding="UTF-8"
        lineEnding="LF"
        editorStatus={
          typingRunState === "typing"
            ? "typing"
            : typingRunState === "paused"
              ? "paused"
              : status === "idle"
                ? "idle"
                : "ready"
        }
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        vscodeBridgeStatus={bridgeConnected ? "connected" : "off"}
        typingDisplay={typingDisplay}
        antiIdle={
          sessionActive
            ? {
                active: antiIdleRunning,
                enabled: antiIdleEnabled,
                pulseCount: antiIdlePulseCount,
                path: antiIdlePath,
              }
            : undefined
        }
        onClickLanguage={() => showSidebarView("settings")}
        onClickLineColumn={goToLinePrompt}
        onClickBridge={handleToggleBridge}
        onClickSaveStatus={() => flushSaveSoon()}
        onClickAntiIdle={() => {
          const next = !antiIdleEnabled;
          setAntiIdleEnabled(next);
          antiIdleEnabledRef.current = next;
        }}
      />

      {/* Productivity overlays — normal workspace only, never in
          code-only mode (this fragment is not rendered there). */}
      <CommandPalette
        key={paletteOpen ? "palette-open" : "palette-closed"}
        open={paletteOpen}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
        onAction={handleIdeCommand}
      />
      <ShortcutsHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <FileSearch
        key={fileSearchOpen ? "search-open" : "search-closed"}
        open={fileSearchOpen}
        files={searchableFiles}
        recentFiles={recentFiles}
        onSelect={(path) => {
          openFileInTab(path);
          setMobileTab("editor");
        }}
        onClose={() => setFileSearchOpen(false)}
      />
      <SessionSummary
        open={summaryOpen}
        summary={summaryData}
        onClose={() => setSummaryOpen(false)}
        onStartNew={() => setIsConfigOpen(true)}
      />
      </>
      )}

      <SessionConfigModal
        key={isConfigOpen ? "open" : "closed"}
        isOpen={isConfigOpen}
        agentMode={agentMode}
        agentReason={agentReason}
        // The persisted coding length lives in this page (restored
        // from localStorage on load); the hook's config only learns
        // it once a session starts, so merge it here — otherwise a
        // reload would always show Long in the modal.
        initialConfig={{ ...config, codingLength, codeOnlyMode, keepAliveEnabled, antiIdleEnabled, humanErrorsEnabled, keyboardDriver }}
        isRunning={status === "working" || status === "break" || status === "paused"}
        onClose={() => setIsConfigOpen(false)}
        onStart={handleStartSession}
        typingSpeed={typingSpeed}
        humanMode={humanModeEnabled}
      />

      <FullScreenCodingMode
        // Remount on every open, so the editor-mounted / load-timeout
        // state inside is fresh per session instead of stale from
        // the previous one.
        key={isCodingModeOpen ? "code-only-open" : "code-only-closed"}
        isOpen={isCodingModeOpen}
        language={activeFile?.language ?? "typescript"}
        content={activeFile?.content ?? ""}
        isAiEditing={aiEditingPath === selectedPath}
        typingSpeed={typingSpeed}
        typingDisplay={typingDisplay}
        codeOnly={codeOnlyMode}
        typingRunState={typingRunState}
        onPauseTyping={handlePauseTyping}
        onResumeTyping={handleResumeTyping}
        onStopTyping={handleStopTyping}
        // Esc (or the close button) returns to the normal workspace:
        // code-only mode closes AND the side panels come back. They
        // were hidden when the session started and only restored on
        // stop before, so Esc left a bare editor with no way back to
        // the Explorer short of stopping the session.
        onExit={() => {
          setIsCodingModeOpen(false);
          setShowPanels(true);
        }}
      />
    </div>
  );
}
