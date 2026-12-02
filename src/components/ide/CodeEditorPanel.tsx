"use client";

import React, { useEffect, useRef } from "react";
import Editor, { OnMount } from "@monaco-editor/react";

interface CodeEditorPanelProps {
  language: string;
  content: string;
  isAiEditing: boolean;
}

export function CodeEditorPanel({
  language,
  content,
  isAiEditing,
}: CodeEditorPanelProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
    editor.focus();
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

  // F11 fullscreen toggle
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        try {
          if (!document.fullscreenElement) {
            await (containerRef.current ?? document.documentElement).requestFullscreen();
          } else {
            await document.exitFullscreen();
          }
        } catch {
          // Ignore if browser blocks fullscreen
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <section
      ref={containerRef}
      className="h-screen w-screen bg-[#1e1e1e] overflow-hidden m-0 p-0"
    >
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
    </section>
  );
}
