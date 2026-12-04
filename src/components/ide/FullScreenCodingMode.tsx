"use client";

import React, { useEffect, useRef, useState } from "react";
import Editor, { OnMount } from "@monaco-editor/react";

interface FullScreenCodingModeProps {
  isOpen: boolean;
  language: string;
  content: string;
  isAiEditing: boolean;
  stage?: string;
  onExit: () => void;
}

export function FullScreenCodingMode({
  isOpen,
  language,
  content,
  isAiEditing,
  stage,
  onExit,
}: FullScreenCodingModeProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [detectedInput, setDetectedInput] = useState<string | null>(null);

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monaco.editor.defineTheme("monokai-pure", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "tag", foreground: "f92672" },
        { token: "attribute.name", foreground: "a6e22e" },
        { token: "attribute.value", foreground: "e6db74" },
        { token: "string", foreground: "e6db74" },
        { token: "keyword", foreground: "f92672" },
        { token: "type", foreground: "66d9ef" },
        { token: "identifier", foreground: "f8f8f2" },
        { token: "comment", foreground: "75715e" },
        { token: "number", foreground: "ae81ff" },
      ],
      colors: {
        "editor.background": "#0d0d0d",
        "editor.foreground": "#f8f8f2",
        "editorIndentGuide.background1": "#222222",
        "editorIndentGuide.activeBackground1": "#3a3a3a",
      },
    });
    monaco.editor.setTheme("monokai-pure");
    editor.focus();
  };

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

  useEffect(() => {
    if (!isOpen) return;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;
    const showSignal = (label: string) => {
      setDetectedInput(label);
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = setTimeout(() => setDetectedInput(null), 900);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onExit();
        return;
      }
      showSignal(`Keyboard: ${e.key === " " ? "Space" : e.key}`);
    };
    const handleMouseDown = () => showSignal("Mouse: Click");
    const handleMouseMove = () => showSignal("Mouse: Active");

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mousemove", handleMouseMove);
      if (clearTimer) clearTimeout(clearTimer);
    };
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
    <div className="fixed inset-0 z-50 h-dvh w-screen flex flex-col bg-[#0d0d0d] overflow-hidden m-0 p-0">
      <button
        type="button"
        onClick={onExit}
        title="Exit Coding Mode (Esc)"
        className="fixed top-2 right-3 z-50 px-2 py-1 rounded text-[11px] font-mono bg-zinc-900/40 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 border border-zinc-800/40 transition cursor-pointer"
      >
        Esc
      </button>
      <div className="flex-1 min-h-0 w-full h-full">
        <Editor
          height="100%"
          width="100%"
          language={language}
          value={content}
          theme="monokai-pure"
          onMount={handleEditorMount}
          options={{
            readOnly: false,
            minimap: { enabled: false },
            fontSize: 16,
            lineHeight: 24,
            lineNumbers: "off",
            glyphMargin: false,
            folding: false,
            lineDecorationsWidth: 0,
            lineNumbersMinChars: 0,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 16, bottom: 16 },
            fontFamily: "var(--font-geist-mono), monospace",
            renderLineHighlight: "none",
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            guides: { indentation: true },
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
