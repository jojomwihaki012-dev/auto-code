"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  upsertFileInTree,
} from "@/lib/demoAgent";
import { findLibrarySteps, pickNextLibraryTask } from "@/lib/libraryAgent";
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
  FileNode,
  SessionConfig,
  TerminalLine,
  TypingSpeed,
} from "@/types/agent";
import { TopBar } from "@/components/ide/TopBar";
import { SessionConfigModal } from "@/components/ide/SessionConfigModal";
import { FileExplorer } from "@/components/ide/FileExplorer";
import { CodeEditorPanel } from "@/components/ide/CodeEditorPanel";
import { RightPanel } from "@/components/ide/RightPanel";
import { TerminalPanel } from "@/components/ide/TerminalPanel";
import { FullScreenCodingMode } from "@/components/ide/FullScreenCodingMode";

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

function computeTypingTick(
  text: string,
  index: number,
  speed: TypingSpeed
): { chunkSize: number; delayMs: number } {
  const speedMultiplier =
    speed === "slow" ? 1.8 : speed === "fast" ? 0.35 : 1.0;

  // 1 character per tick for ~5 chars/sec at Normal
  const chunkSize = 1;
  const nextChar = text[index] ?? "";

  // Base delay calibrated for ~5 chars/sec at Normal (~180-220ms per char)
  let delayMs = (180 + Math.random() * 40) * speedMultiplier;

  if (nextChar === " ") {
    delayMs += (40 + Math.random() * 50) * speedMultiplier;
  } else if (nextChar === "\n") {
    delayMs += (140 + Math.random() * 140) * speedMultiplier;
  } else if (nextChar === "{" || nextChar === "}" || nextChar === ";") {
    delayMs += (120 + Math.random() * 120) * speedMultiplier;
  }

  // Occasional brief "thinking" pause at line/statement boundaries
  if ((nextChar === "\n" || nextChar === ";") && Math.random() < 0.05) {
    delayMs += (300 + Math.random() * 350) * speedMultiplier;
  }

  return { chunkSize, delayMs: Math.round(delayMs) };
}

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
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [currentTaskTitle, setCurrentTaskTitle] = useState<string | null>(null);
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

  // Latest session values for the typing loop, which intentionally only
  // restarts when `status` changes (adding these as effect deps would
  // restart typing on every keystroke / file change).
  const sessionSnapshotRef = useRef({ agentMode, config, cycleCount, files, tasks });
  useEffect(() => {
    sessionSnapshotRef.current = { agentMode, config, cycleCount, files, tasks };
  }, [agentMode, config, cycleCount, files, tasks]);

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
          if (Array.isArray(data.state.files)) setFiles(data.state.files);
          if (Array.isArray(data.state.tasks)) setTasks(data.state.tasks);
          if (Array.isArray(data.state.activities))
            setActivities(data.state.activities);
          if (typeof data.state.previewHtml === "string")
            setPreviewHtml(data.state.previewHtml);
        }
      })
      .catch(() => {});
  }, [router]);

  // Auto-save project files and coding progress when working
  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => {
      setSaveStatus("saving");
      fetch("/api/agent/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: config.task,
          files,
          tasks,
          activities: activities.slice(0, 30),
          previewHtml,
        }),
      })
        .then((r) => {
          if (r.ok) setSaveStatus("saved");
        })
        .catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [status, config.task, files, tasks, activities, previewHtml]);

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

  const handleStartSession = async (nextConfig: SessionConfig) => {
    const trialRes = await fetch("/api/trial/start", { method: "POST" });
    if (trialRes.status === 403) {
      router.push("/pricing");
      return;
    }

    const libraryMatches = findLibrarySteps(nextConfig.task);
    const newPlan =
      libraryMatches.length > 0
        ? {
            tasks: libraryMatches.map((m) => ({
              id: m.id,
              title: `${m.title} (${m.filePath})`,
              status: "pending" as const,
              filePath: m.filePath,
            })),
            steps: libraryMatches.map((m) => ({
              id: m.id,
              taskTitle: `${m.title} (${m.filePath})`,
              action: "create" as const,
              filePath: m.filePath,
              language: m.language,
              code: m.content,
            })),
          }
        : { tasks: [], steps: [] };

    planRef.current = newPlan;
    stepIndexRef.current = 0;
    charIndexRef.current = 0;

    setFiles(INITIAL_FILES);
    setSelectedPath("src/components/App.tsx");
    setAiEditingPath(null);
    setTasks(newPlan.tasks);
    setCurrentTaskTitle(newPlan.steps[0]?.taskTitle ?? null);
    setPreviewHtml(DEFAULT_PREVIEW_HTML);
    setActivities([]);
    appendTerminal(`$ codebona start --task "${nextConfig.task}"`, "command");

    if (agentMode === "demo" && libraryMatches.length === 0) {
      const msg =
        "No suitable recipe found in codebona-library-agent.json for this task. Try keywords like landing, contact, faq, dark mode, tabs, modal, python, java, sql, test, or readme.";
      appendTerminal(msg, "info");
      appendActivity(msg, "system");
    } else {
      appendActivity(
        agentMode === "live"
          ? "Started live AI coding session"
          : `Started Library Mode (${libraryMatches.length} matching recipes)`,
        "system"
      );
    }

    setShowPanels(false);
    setShowTerminal(true);
    setIsCodingModeOpen(true);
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

  const handleStopSession = () => {
    setAiEditingPath(null);
    setShowPanels(true);
    appendTerminal("Session stopped by user.", "stderr");
    appendActivity("Session stopped", "system");
    stopSession();
  };

  const handleUploadFile = (fileName: string, content: string) => {
    const filePath = `uploads/${fileName}`;
    const language = detectLanguage(fileName);
    setSelectedPath(filePath);
    setFiles((prev) => upsertFileInTree(prev, filePath, "", language));
    setUploadJob({ filePath, language, content });
    appendTerminal(`$ codebona retype "${filePath}" (${content.length} chars)`, "command");
    appendActivity(`Uploaded & retyping ${filePath}`, "create", "A-to-Z retype");
  };

  // Retype uploaded file from A to Z at realistic human typing speed
  useEffect(() => {
    if (!uploadJob) return;
    let index = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tickUpload = () => {
      if (cancelled) return;
      const { chunkSize, delayMs } = computeTypingTick(
        uploadJob.content,
        index,
        typingSpeedRef.current
      );
      const nextIndex = Math.min(uploadJob.content.length, index + chunkSize);
      const partial = uploadJob.content.slice(0, nextIndex);

      setAiEditingPath(uploadJob.filePath);
      setFiles((prev) =>
        upsertFileInTree(prev, uploadJob.filePath, partial, uploadJob.language)
      );
      index = nextIndex;

      if (nextIndex >= uploadJob.content.length) {
        setAiEditingPath(null);
        setUploadJob(null);
        appendTerminal(`✓ Finished retyping ${uploadJob.filePath}`, "success");
        return;
      }
      timeoutId = setTimeout(tickUpload, delayMs);
    };

    timeoutId = setTimeout(tickUpload, 120);
    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [uploadJob]);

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
    });
    return () => {
      cancelled = true;
    };
  }, [status]);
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
            setFiles((prev) =>
              upsertFileInTree(
                prev,
                step.filePath,
                step.content,
                step.language || "typescript"
              )
            );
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
        // Automatically select the next unused coding task while the coding timer is active
        const nextAuto = pickNextLibraryTask();
        const nextSteps = findLibrarySteps(nextAuto.taskDescription);

        if (nextSteps.length > 0) {
          const newSteps = nextSteps.map((m) => ({
            id: `${m.id}-${Date.now()}`,
            taskTitle: `${m.title} (${m.filePath})`,
            action: "create" as const,
            filePath: m.filePath,
            language: m.language,
            code: m.content,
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
        const { chunkSize, delayMs } = computeTypingTick(
          fullCode,
          charIndexRef.current,
          typingSpeedRef.current
        );
        const nextCharIndex = Math.min(
          fullCode.length,
          charIndexRef.current + chunkSize
        );
        const newChunk = fullCode.slice(charIndexRef.current, nextCharIndex);
        const partialCode = fullCode.slice(0, nextCharIndex);

        if (charIndexRef.current === 0) {
          bridgeRef.current?.sendOpen(currentStep.filePath);
        }
        if (newChunk) {
          bridgeRef.current?.sendType(newChunk);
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

        charIndexRef.current = nextCharIndex;

        if (nextCharIndex >= fullCode.length) {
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
          setTasks((prev) =>
            prev.map((t) =>
              t.id === currentStep.id ? { ...t, status: "completed" } : t
            )
          );
          setAiEditingPath(null);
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
  }, [status]);

  const activeFile = useMemo(
    () => findFileByPath(files, selectedPath),
    [files, selectedPath]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#07070b] text-zinc-100 overflow-hidden">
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
          onLogout={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            router.push("/login");
          }}
          onOpenConfig={() => setIsConfigOpen(true)}
        onPause={pauseSession}
        onResume={resumeSession}
        onStop={handleStopSession}
      />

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

      {/* Main IDE Workspace */}
      <main
        className={`flex-1 min-h-0 flex flex-col ${
          !showPanels || isEditorFocused
            ? "lg:grid lg:grid-cols-1"
            : "lg:grid lg:grid-cols-[240px_1fr_360px]"
        }`}
      >
        {/* Left: File Explorer */}
        {showPanels && !isEditorFocused && (
          <div
            className={`${
              mobileTab === "explorer" ? "flex-1 min-h-0" : "hidden"
            } lg:block lg:min-h-0`}
          >
            <FileExplorer
              files={files}
              selectedPath={selectedPath}
              aiEditingPath={aiEditingPath}
              onSelectFile={(path) => {
                setSelectedPath(path);
                setMobileTab("editor");
              }}
            />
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
            />
          </div>
          {showTerminal && !isEditorFocused && (
            <>
              <div
                role="separator"
                aria-orientation="horizontal"
                title="Drag to resize terminal"
                onMouseDown={(e) => {
                  const startY = e.clientY;
                  const startHeight = terminalHeight;
                  const onMove = (ev: MouseEvent) => {
                    const delta = startY - ev.clientY;
                    setTerminalHeight(
                      Math.min(420, Math.max(80, startHeight + delta))
                    );
                  };
                  const onUp = () => {
                    window.removeEventListener("mousemove", onMove);
                    window.removeEventListener("mouseup", onUp);
                  };
                  window.addEventListener("mousemove", onMove);
                  window.addEventListener("mouseup", onUp);
                }}
                className="hidden lg:block h-1 bg-zinc-900 hover:bg-cyan-500/50 cursor-row-resize transition-colors"
              />
              <div
                style={{ height: `${terminalHeight}px` }}
                className={`${
                  mobileTab === "terminal" ? "flex-1 min-h-0" : "hidden lg:block"
                } shrink-0`}
              >
                <TerminalPanel lines={terminalLines} />
              </div>
            </>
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
            />
          </div>
        )}
      </main>

      <SessionConfigModal
        key={isConfigOpen ? "open" : "closed"}
        isOpen={isConfigOpen}
        agentMode={agentMode}
        agentReason={agentReason}
        initialConfig={config}
        isRunning={status === "working" || status === "break" || status === "paused"}
        onClose={() => setIsConfigOpen(false)}
        onStart={handleStartSession}
      />

      <FullScreenCodingMode
        isOpen={isCodingModeOpen}
        language={activeFile?.language ?? "typescript"}
        content={activeFile?.content ?? ""}
        isAiEditing={aiEditingPath === selectedPath}
        onExit={() => setIsCodingModeOpen(false)}
      />
    </div>
  );
}
