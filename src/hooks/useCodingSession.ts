"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SessionConfig, SessionStatus } from "@/types/agent";

export const MIN_SESSION_MINUTES = 90; // 1h 30m
export const MAX_SESSION_MINUTES = 600; // 10h
export const DEFAULT_SESSION_MINUTES = 120; // 2h
export const DEFAULT_WORK_INTERVAL_MINUTES = 60; // 1h
export const DEFAULT_REST_INTERVAL_MINUTES = 3; // 3m

export interface CodingSessionState {
  status: SessionStatus;
  config: SessionConfig;
  /** Remaining total coding time in seconds (only counts down during 'working') */
  remainingTotalSeconds: number;
  /** Remaining seconds in current work interval */
  remainingWorkSeconds: number;
  /** Remaining seconds in current break */
  remainingBreakSeconds: number;
  /** Overall completion percentage (0 - 100) */
  progressPercent: number;
  /** Which work cycle we are in (1-indexed) */
  cycleCount: number;
}

export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function useCodingSession(initialConfig?: Partial<SessionConfig>) {
  const [config, setConfig] = useState<SessionConfig>({
    task:
      initialConfig?.task ??
      "Build a modern SaaS analytics dashboard with real-time charts, dark mode, and responsive layout",
    totalDurationMinutes:
      initialConfig?.totalDurationMinutes ?? DEFAULT_SESSION_MINUTES,
    workIntervalMinutes:
      initialConfig?.workIntervalMinutes ?? DEFAULT_WORK_INTERVAL_MINUTES,
    restIntervalMinutes:
      initialConfig?.restIntervalMinutes ?? DEFAULT_REST_INTERVAL_MINUTES,
  });

  const [status, setStatus] = useState<SessionStatus>("idle");
  const [remainingTotalSeconds, setRemainingTotalSeconds] = useState(
    config.totalDurationMinutes * 60
  );
  const [remainingWorkSeconds, setRemainingWorkSeconds] = useState(
    config.workIntervalMinutes * 60
  );
  const [remainingBreakSeconds, setRemainingBreakSeconds] = useState(
    config.restIntervalMinutes * 60
  );
  const [cycleCount, setCycleCount] = useState(1);

  // Track what status we were in before pausing so Resume returns to it
  const prePauseStatusRef = useRef<"working" | "break">("working");

  const startSession = useCallback(
    (nextConfig?: SessionConfig) => {
      const activeConfig = nextConfig ?? config;
      const clampedTotal = Math.min(
        MAX_SESSION_MINUTES,
        Math.max(MIN_SESSION_MINUTES, activeConfig.totalDurationMinutes)
      );
      const normalized: SessionConfig = {
        ...activeConfig,
        totalDurationMinutes: clampedTotal,
        workIntervalMinutes: Math.max(1, activeConfig.workIntervalMinutes),
        restIntervalMinutes: Math.max(1, activeConfig.restIntervalMinutes),
      };

      setConfig(normalized);
      setRemainingTotalSeconds(normalized.totalDurationMinutes * 60);
      setRemainingWorkSeconds(normalized.workIntervalMinutes * 60);
      setRemainingBreakSeconds(normalized.restIntervalMinutes * 60);
      setCycleCount(1);
      prePauseStatusRef.current = "working";
      setStatus("working");
    },
    [config]
  );

  const pauseSession = useCallback(() => {
    setStatus((prev) => {
      if (prev === "working" || prev === "break") {
        prePauseStatusRef.current = prev;
        return "paused";
      }
      return prev;
    });
  }, []);

  const resumeSession = useCallback(() => {
    setStatus((prev) => {
      if (prev === "paused") {
        return prePauseStatusRef.current;
      }
      return prev;
    });
  }, []);

  const stopSession = useCallback(() => {
    setStatus("idle");
    setRemainingTotalSeconds(config.totalDurationMinutes * 60);
    setRemainingWorkSeconds(config.workIntervalMinutes * 60);
    setRemainingBreakSeconds(config.restIntervalMinutes * 60);
    setCycleCount(1);
  }, [config]);

  // Main timestamp-based tick loop (prevents drift when tab is backgrounded)
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    if (status !== "working" && status !== "break") return;
    lastTickRef.current = Date.now();

    const timer = setInterval(() => {
      const now = Date.now();
      const deltaSec = Math.max(1, Math.floor((now - lastTickRef.current) / 1000));
      lastTickRef.current = now;

      if (status === "working") {
        setRemainingTotalSeconds((prevTotal) => {
          const nextTotal = Math.max(0, prevTotal - deltaSec);
          if (nextTotal <= 0) {
            setStatus("completed");
            return 0;
          }
          return nextTotal;
        });

        setRemainingWorkSeconds((prevWork) => {
          const nextWork = prevWork - deltaSec;
          if (nextWork <= 0) {
            setRemainingBreakSeconds(config.restIntervalMinutes * 60);
            setStatus("break");
            return config.workIntervalMinutes * 60;
          }
          return nextWork;
        });
      } else if (status === "break") {
        setRemainingBreakSeconds((prevBreak) => {
          const nextBreak = prevBreak - deltaSec;
          if (nextBreak <= 0) {
            setCycleCount((c) => c + 1);
            setRemainingWorkSeconds(config.workIntervalMinutes * 60);
            setStatus("working");
            return config.restIntervalMinutes * 60;
          }
          return nextBreak;
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [
    status,
    config.restIntervalMinutes,
    config.workIntervalMinutes,
  ]);

  const totalSeconds = config.totalDurationMinutes * 60;
  const elapsedSeconds = Math.max(0, totalSeconds - remainingTotalSeconds);
  const progressPercent =
    totalSeconds > 0 ? Math.min(100, (elapsedSeconds / totalSeconds) * 100) : 0;

  return {
    status,
    config,
    setConfig,
    remainingTotalSeconds,
    remainingWorkSeconds,
    remainingBreakSeconds,
    progressPercent,
    cycleCount,
    startSession,
    pauseSession,
    resumeSession,
    stopSession,
  };
}
