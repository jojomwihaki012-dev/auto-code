"use client";

import React, { useEffect, useState } from "react";
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  Cpu,
  Download,
  FolderSync,
  Pin,
  Plug,
  Terminal as TerminalIcon,
  PanelLeft,
  UserCircle2,
  LogOut,
  CreditCard,
  Shield,
} from "lucide-react";
import { AgentMode, SessionStatus } from "@/types/agent";
import { formatDuration } from "@/hooks/useCodingSession";

interface TopBarProps {
  agentMode: AgentMode;
  status: SessionStatus;
  remainingTotalSeconds: number;
  remainingWorkSeconds: number;
  remainingBreakSeconds: number;
  progressPercent: number;
  localFolderName: string | null;
  onConnectLocalFolder: () => void;
  bridgeConnected: boolean;
  onToggleBridge: () => void;
  showTerminal: boolean;
  onToggleTerminal: () => void;
  showPanels: boolean;
  onTogglePanels: () => void;
  userEmail?: string | null;
  userRole?: string | null;
  saveStatus?: "idle" | "saving" | "saved";
  /** Epoch ms of the last successful auto-save, for the "Saved HH:MM" label. */
  lastSavedAt?: number | null;
  onLogout?: () => void;
  onOpenConfig: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  /** Desktop shell (Tauri) only: show the always-on-top pin. The
      pin keeps the window above other apps while code-only mode
      is on screen. Absent in the browser. */
  isDesktop?: boolean;
  alwaysOnTop?: boolean;
  onToggleAlwaysOnTop?: () => void;
  /** Keep-alive status (normal workspace only — never shown in
      code-only mode, where no words are on screen). */
  keepAliveEnabled?: boolean;
  keepAliveState?: "off" | "alive" | "stale" | "reconnecting";
  /** Epoch ms of the last successful heartbeat, or null. */
  lastHeartbeatAt?: number | null;
  /** Epoch ms "now" (ticked by the parent) for the "Xs ago" label. */
  keepAliveNowMs?: number;
}

const STATUS_META: Record<
  SessionStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  idle: {
    label: "Ready",
    dotClass: "bg-zinc-400",
    badgeClass: "bg-zinc-800/80 text-zinc-300 border-zinc-700",
  },
  working: {
    label: "Working",
    dotClass: "bg-cyan-400 animate-pulse shadow-[0_0_8px_#06b6d4]",
    badgeClass: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
  },
  break: {
    label: "Taking a break",
    dotClass: "bg-purple-400 animate-pulse shadow-[0_0_8px_#a855f7]",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  paused: {
    label: "Paused",
    dotClass: "bg-amber-400",
    badgeClass: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  },
  completed: {
    label: "Completed",
    dotClass: "bg-emerald-400",
    badgeClass: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  },
};

export function TopBar({
  agentMode,
  status,
  remainingTotalSeconds,
  remainingWorkSeconds,
  remainingBreakSeconds,
  progressPercent,
  localFolderName,
  onConnectLocalFolder,
  bridgeConnected,
  onToggleBridge,
  showTerminal,
  onToggleTerminal,
  showPanels,
  onTogglePanels,
  userEmail,
  userRole,
  saveStatus,
  lastSavedAt,
  onLogout,
  onOpenConfig,
  onPause,
  onResume,
  onStop,
  isDesktop = false,
  alwaysOnTop = false,
  onToggleAlwaysOnTop,
  keepAliveEnabled = true,
  keepAliveState = "off",
  lastHeartbeatAt = null,
  keepAliveNowMs = 0,
}: TopBarProps) {
  const meta = STATUS_META[status];
  const [accountOpen, setAccountOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
  } | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
        }
      );
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const isActiveCoding =
    status === "working" || status === "break" || status === "paused";

  // Auto-save indicator, shared by both headers below: the compact
  // header shown while a session is coding and the full header
  // shown when idle. It used to live only in the full header, so
  // during a session — exactly when auto-save matters — nothing
  // ever said "Saved".
  const saveIndicator = (
    <>
      {saveStatus === "saving" && (
        <span className="text-[11px] font-mono text-zinc-400">
          Saving…
        </span>
      )}
      {saveStatus === "saved" && (
        <span
          className="text-[11px] font-mono text-emerald-400"
          title={
            lastSavedAt
              ? `Last auto-save at ${new Date(lastSavedAt).toLocaleTimeString()}`
              : "Workspace saved"
          }
        >
          Saved
          {lastSavedAt
            ? ` ${new Date(lastSavedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}`
            : ""}
        </span>
      )}
    </>
  );

  if (isActiveCoding) {
    return (
      <header className="h-9 border-b border-zinc-800/80 bg-[#07070b] px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`h-2 w-2 rounded-full shrink-0 ${meta.dotClass}`} />
          <span className="text-xs font-medium text-zinc-200 truncate">
            {meta.label}
          </span>
          <span className="text-xs font-mono text-zinc-400">
            {formatDuration(remainingTotalSeconds)}
          </span>
          {status === "break" && (
            <span className="text-xs font-mono text-purple-300">
              Break {formatDuration(remainingBreakSeconds)}
            </span>
          )}
          <div className="hidden sm:block w-24 h-1 rounded-full bg-zinc-900 overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {/* Keep-alive status — normal workspace only. "Alive ·
              12s ago" is the last successful heartbeat; stale means
              no heartbeat in over a minute; off means keep-alive is
              turned off in session settings. */}
          <span
            title={
              keepAliveEnabled
                ? keepAliveState === "alive"
                  ? "Keep-alive is on: heartbeat every 30s, wake lock held while coding. It cannot keep a closed browser alive, and it never extends your trial."
                  : keepAliveState === "reconnecting"
                    ? "Keep-alive is trying to reconnect — your typed code is still saved locally and will resume."
                    : "Keep-alive heartbeat is stale — no heartbeat in over a minute."
                : "Keep-alive is off — turn it on in session settings to heartbeat, hold the wake lock and resume after reload."
            }
            className={`hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              !keepAliveEnabled
                ? "bg-zinc-800/80 text-zinc-400 border-zinc-700"
                : keepAliveState === "alive"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/30"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                !keepAliveEnabled
                  ? "bg-zinc-500"
                  : keepAliveState === "alive"
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400 animate-pulse"
              }`}
            />
            {!keepAliveEnabled
              ? "Keep-alive off"
              : keepAliveState === "reconnecting"
                ? "Reconnecting…"
                : keepAliveState === "stale"
                  ? `Heartbeat stale · ${
                      lastHeartbeatAt !== null
                        ? `${Math.max(
                            0,
                            Math.floor((keepAliveNowMs - lastHeartbeatAt) / 1000)
                          )}s ago`
                        : "never"
                    }`
                  : `Alive · ${
                      lastHeartbeatAt !== null
                        ? Math.floor(
                            (keepAliveNowMs - lastHeartbeatAt) / 1000
                          ) < 5
                          ? "just now"
                          : `${Math.max(
                              0,
                              Math.floor(
                                (keepAliveNowMs - lastHeartbeatAt) / 1000
                              )
                            )}s ago`
                        : "no heartbeat yet"
                    }`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {saveIndicator}
          {isDesktop && (
            <button
              type="button"
              onClick={onToggleAlwaysOnTop}
              aria-pressed={alwaysOnTop}
              title={
                alwaysOnTop
                  ? "Always on top: on (click to turn off)"
                  : "Always on top: off (keep this window above other apps)"
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition cursor-pointer ${
                alwaysOnTop
                  ? "bg-cyan-600/20 text-cyan-300"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Pin className="h-3 w-3" />
              <span className="hidden sm:inline">On top</span>
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePanels}
            title={showPanels ? "Hide Side Panels" : "Show Side Panels"}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition cursor-pointer ${
              showPanels
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <PanelLeft className="h-3 w-3" />
            <span className="hidden sm:inline">Panels</span>
          </button>

          <button
            type="button"
            onClick={onToggleTerminal}
            title={showTerminal ? "Hide Terminal" : "Show Terminal"}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition cursor-pointer ${
              showTerminal
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <TerminalIcon className="h-3 w-3" />
            <span className="hidden sm:inline">Terminal</span>
          </button>

          {status === "paused" ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
            >
              <Play className="h-3 w-3" /> Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition cursor-pointer"
            >
              <Pause className="h-3 w-3" /> Pause
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-rose-300 hover:bg-rose-500/15 transition cursor-pointer"
          >
            <Square className="h-3 w-3" /> Stop
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-zinc-800/90 bg-[#0b0c12] px-3 sm:px-5 py-2.5 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Brand + Demo Mode Badge */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center shadow-[0_0_16px_rgba(139,92,246,0.4)]">
              <Cpu className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-white text-sm sm:text-base">
                  CodeBona <span className="text-cyan-400">AI</span>
                </span>
                {agentMode === "live" ? (
                  <span
                    title="Connected to real server-side Gemini AI coding agent."
                    className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  >
                    LIVE AGENT
                  </span>
                ) : agentMode === "library" ? (
                  <span
                    title="Connected to local codebona-library-agent.json (23 recipes, 11 templates). No API key required."
                    className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30"
                  >
                    LIBRARY AGENT
                  </span>
                ) : (
                  <span
                    title="Simulated autonomous coding agent. Set GEMINI_API_KEY on the server to enable Live Agent."
                    className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  >
                    DEMO MODE
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Status Pill */}
          <div
            className={`hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border ${meta.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
            <span>{meta.label}</span>
          </div>
        </div>

        {/* Timers */}
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          <div className="flex flex-col items-end sm:items-center">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500">
              Remaining
            </span>
            <span className="font-mono font-semibold text-zinc-100">
              {formatDuration(remainingTotalSeconds)}
            </span>
          </div>

          <div className="hidden md:flex flex-col items-center">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500">
              Next Break
            </span>
            <span className="font-mono text-zinc-300">
              {formatDuration(remainingWorkSeconds)}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onConnectLocalFolder}
            title={
              localFolderName
                ? `Syncing files to local folder: ${localFolderName} (open this folder in VS Code)`
                : "Sync files to a local folder on your PC so VS Code updates live"
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              localFolderName
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-800 hover:border-purple-500/40"
            }`}
          >
            <FolderSync className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {localFolderName ? `Synced: ${localFolderName}` : "Sync VS Code"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleBridge}
            title={
              bridgeConnected
                ? "Connected to VS Code WebSocket Bridge (ws://127.0.0.1:4545)"
                : "Connect to VS Code WebSocket Bridge (ws://127.0.0.1:4545)"
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              bridgeConnected
                ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-800 hover:border-cyan-500/40"
            }`}
          >
            <Plug className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {bridgeConnected ? "Bridge On" : "VS Code Bridge"}
            </span>
          </button>

          {saveIndicator}

          {userEmail && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 transition cursor-pointer"
              >
                <UserCircle2 className="h-3.5 w-3.5 text-purple-400" />
                <span className="hidden lg:inline max-w-[120px] truncate">
                  {userEmail}
                </span>
              </button>

              {accountOpen && (
                <>
                  {/* Click-away layer so the menu closes when clicking elsewhere */}
                  <button
                    type="button"
                    aria-label="Close account menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setAccountOpen(false)}
                  />
                  <div role="menu" className="absolute right-0 mt-2 w-52 rounded-xl border border-zinc-800 bg-[#0f1017] shadow-2xl py-1.5 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-zinc-800">
                    <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                      My Account
                    </p>
                    <p className="text-zinc-200 font-medium truncate">
                      {userEmail}
                    </p>
                  </div>
                  {/* "My Projects" was a dead button (it only closed this
                      menu) and there is no projects-list page; the workspace
                      itself is the project view, so it was removed rather
                      than left as a no-op. */}
                  <a
                    href="/api/agent/export"
                    download="codebona-project.zip"
                    className="w-full flex items-center gap-2 px-3 py-2 text-zinc-300 hover:bg-zinc-800/60"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    Download Project (.zip)
                  </a>
                  <a
                    href="/pricing"
                    className="w-full flex items-center gap-2 px-3 py-2 text-zinc-300 hover:bg-zinc-800/60"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-purple-400" />
                    Subscription
                  </a>
                  <a
                    href="/guide"
                    className="w-full flex items-center gap-2 px-3 py-2 text-zinc-300 hover:bg-zinc-800/60"
                  >
                    How to Use
                  </a>
                  <a
                    href="/security"
                    className="w-full flex items-center gap-2 px-3 py-2 text-zinc-300 hover:bg-zinc-800/60"
                  >
                    Security &amp; Privacy
                  </a>
                  <a
                    href="https://wa.me/254701265762?text=Hello%20CodeBona%20AI%20Customer%20Support.%20I%20need%20help%20with%20my%20account."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center gap-2 px-3 py-2 text-emerald-300 hover:bg-emerald-500/10"
                  >
                    WhatsApp Support
                  </a>
                  {userRole === "admin" && (
                    <a
                      href="/admin"
                      className="w-full flex items-center gap-2 px-3 py-2 text-amber-300 hover:bg-zinc-800/60"
                    >
                      <Shield className="h-3.5 w-3.5" />
                      Admin Dashboard
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onLogout?.();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-rose-300 hover:bg-rose-500/10 border-t border-zinc-800 mt-1 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log Out
                  </button>
                  </div>
                </>
              )}
            </div>
          )}

          {installPrompt && !isInstalled && (
            <button
              type="button"
              onClick={handleInstallClick}
              title="Install CodeBona AI as a desktop or mobile app"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-cyan-500/30 transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}
          {status === "idle" || status === "completed" ? (
            <button
              onClick={onOpenConfig}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white shadow-[0_0_16px_rgba(6,182,212,0.25)] transition cursor-pointer"
            >
              {status === "completed" ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" /> New Session
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" /> Start Coding
                </>
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenConfig}
                title="Session Settings"
                aria-label="Session settings"
                className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>

              {status === "paused" ? (
                <button
                  onClick={onResume}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" /> Resume
                </button>
              ) : (
                <button
                  onClick={onPause}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              )}

              <button
                onClick={onStop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" /> Stop
              </button>
            </>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-1.5 rounded-full bg-zinc-900 overflow-hidden border border-zinc-800/80">
          <div
            className="h-full bg-gradient-to-r from-purple-500 via-cyan-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-zinc-400 w-12 text-right">
          {progressPercent.toFixed(1)}%
        </span>
        {status === "completed" && (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Done
          </span>
        )}
      </div>
    </header>
  );
}
