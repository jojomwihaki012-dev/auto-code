"use client";

import React, { useEffect, useRef } from "react";
import Editor, { OnMount } from "@monaco-editor/react";
import { Maximize2, Minimize2 } from "lucide-react";

interface CodeEditorPanelProps {
  language: string;
  content: string;
  isAiEditing: boolean;
  isFocused: boolean;
  onToggleFocus: () => void;
}

export function CodeEditorPanel({
  language,
  content,
  isAiEditing,
  isFocused,
  onToggleFocus,
}: CodeEditorPanelProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  // Move cursor smoothly as code is typed
  useEffect(() => {
    const lines = content.split("\n");
    const lineNumber = Math.max(1, lines.length);
    const column = Math.max(1, (lines[lines.length - 1]?.length ?? 0) + 1);

    if (isAiEditing && content.length > 0 && editorRef.current) {
      editorRef.current.setPosition({ lineNumber, column });
      editorRef.current.revealPositionInCenterIfOutsideViewport({
        lineNumber,
        column,
      });
    }
  }, [content, isAiEditing]);

  // Support Escape key to exit full-screen/focus mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFocused) {
        onToggleFocus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFocused, onToggleFocus]);

  const handleExpandClick = async () => {
    if (!isFocused) {
      try {
        if (containerRef.current?.requestFullscreen) {
          await containerRef.current.requestFullscreen();
        }
      } catch {
        // CSS fixed inset-0 fallback handles full-screen
      }
      onToggleFocus();
    } else {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
      onToggleFocus();
    }
  };

  return (
    <section
      ref={containerRef}
      className={`${
        isFocused
          ? "fixed inset-0 z-50 h-screen w-screen"
          : "relative h-full w-full"
      } flex flex-col bg-[#07070b] min-w-0`}
    >
      {/* Minimal unobtrusive expand/full-screen button */}
      <button
        type="button"
        onClick={handleExpandClick}
        title={isFocused ? "Exit Full Screen (Esc)" : "Expand Full Screen"}
        className="absolute top-2.5 right-3 z-20 p-1.5 rounded-md bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 border border-zinc-800/80 backdrop-blur-sm transition cursor-pointer"
      >
        {isFocused ? (
          <Minimize2 className="h-3.5 w-3.5" />
        ) : (
          <Maximize2 className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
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
            padding: { top: 16, bottom: 16 },
            fontFamily: "var(--font-geist-mono), monospace",
            renderLineHighlight: "all",
            cursorBlinking: "blink",
            cursorStyle: "line",
            smoothScrolling: true,
            tabSize: 2,
          }}
        />
      </div>
    </section>
  );
}
