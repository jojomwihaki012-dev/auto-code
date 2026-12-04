"use client";

import React, { useEffect, useRef } from "react";
import Editor, { OnMount } from "@monaco-editor/react";

interface FullScreenCodingModeProps {
  isOpen: boolean;
  language: string;
  content: string;
  isAiEditing: boolean;
  onExit: () => void;
}

export function FullScreenCodingMode({
  isOpen,
  language,
  content,
  isAiEditing,
  onExit,
}: FullScreenCodingModeProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
    editor.focus();
  };

  useEffect(() => {
    if (!isOpen) return;
    let wakeLock: WakeLockSentinel | null = null;

    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeLock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Ignore if browser/OS denies wake lock
      }
    };

    requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    return () => {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [isOpen]);

  // Esc exits full-screen coding mode.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onExit]);

  useEffect(() => {
    if (!isOpen || !isAiEditing || !content || !editorRef.current) return;
    window.dispatchEvent(
      new CustomEvent("codebona:typing-signal", {
        detail: { isAiEditing: true, length: content.length },
      })
    );
    const lines = content.split("\n");
    const lineNumber = Math.max(1, lines.length);
    const column = Math.max(1, (lines[lines.length - 1]?.length ?? 0) + 1);
    editorRef.current.setPosition({ lineNumber, column });
    editorRef.current.revealPositionInCenterIfOutsideViewport({
      lineNumber,
      column,
    });
  }, [isOpen, content, isAiEditing]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 h-dvh w-screen flex flex-col bg-[#1e1e1e] overflow-hidden m-0 p-0">
      <button
        type="button"
        onClick={onExit}
        title="Exit Coding Mode (Esc)"
        className="fixed top-2 right-3 z-50 px-2 py-1 rounded text-[11px] font-mono bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 border border-zinc-800/80 transition cursor-pointer"
      >
        Esc
      </button>
      <div className="flex-1 min-h-0 w-full">
        <Editor
          height="100%"
          width="100%"
          language={language}
          value={content}
          theme="vs-dark"
          onMount={handleEditorMount}
          options={{
            readOnly: false,
            minimap: { enabled: false },
            fontSize: 14,
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 0, bottom: 0 },
            fontFamily: "var(--font-geist-mono), monospace",
            renderLineHighlight: "all",
            cursorBlinking: "blink",
            cursorStyle: "line",
            smoothScrolling: true,
            tabSize: 2,
          }}
        />
      </div>
    </div>
  );
}
