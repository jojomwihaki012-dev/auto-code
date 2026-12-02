"use client";

import React, { useEffect, useRef, useState } from "react";
import Editor, { OnMount } from "@monaco-editor/react";
import { FileCode2, Sparkles, Gauge, Upload, Keyboard, Maximize2, Minimize2 } from "lucide-react";
import { TypingSpeed } from "@/types/agent";

interface CodeEditorPanelProps {
  filePath: string;
  language: string;
  content: string;
  isAiEditing: boolean;
  typingSpeed: TypingSpeed;
  onChangeTypingSpeed: (speed: TypingSpeed) => void;
  onUploadFile: (fileName: string, content: string) => void;
  isFocused: boolean;
  onToggleFocus: () => void;
}

export function CodeEditorPanel({
  filePath,
  language,
  content,
  isAiEditing,
  typingSpeed,
  onChangeTypingSpeed,
  onUploadFile,
  isFocused,
  onToggleFocus,
}: CodeEditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [lastKey, setLastKey] = useState<string | null>(null);

  const speeds: { id: TypingSpeed; label: string }[] = [
    { id: "slow", label: "Slow" },
    { id: "normal", label: "Normal" },
    { id: "fast", label: "Fast" },
  ];

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  // Move cursor smoothly & show keyboard-style typing feedback as code is typed
  useEffect(() => {
    const lines = content.split("\n");
    const lineNumber = Math.max(1, lines.length);
    const column = Math.max(1, (lines[lines.length - 1]?.length ?? 0) + 1);
    setCursorPos({ line: lineNumber, col: column });

    if (isAiEditing && content.length > 0) {
      const ch = content[content.length - 1];
      const keyLabel =
        ch === "\n" ? "Enter" : ch === " " ? "Space" : ch === "\t" ? "Tab" : ch;
      setLastKey(keyLabel);

      if (editorRef.current) {
        editorRef.current.setPosition({ lineNumber, column });
        editorRef.current.revealPositionInCenterIfOutsideViewport({
          lineNumber,
          column,
        });
      }
    } else if (!isAiEditing) {
      setLastKey(null);
    }
  }, [content, isAiEditing]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onUploadFile(file.name, text);
    e.target.value = "";
  };

  return (
    <section className="h-full flex flex-col bg-[#07070b] min-w-0">
      {/* Editor Tab Header */}
      <div className="h-10 px-3 border-b border-zinc-800/90 bg-[#0b0c12] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="h-4 w-4 text-purple-400 shrink-0" />
          <span className="text-xs font-mono text-zinc-200 truncate">
            {filePath || "No file selected"}
          </span>
          {isAiEditing && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
              <Sparkles className="h-2.5 w-2.5 animate-pulse" />
              AI Writing
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Upload a file and retype it from A to Z"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-medium bg-zinc-900 hover:bg-zinc-800 text-cyan-300 border border-zinc-800 hover:border-cyan-500/40 transition cursor-pointer"
          >
            <Upload className="h-3 w-3" />
            <span className="hidden sm:inline">Upload &amp; Retype</span>
          </button>

          <div
            className="hidden sm:flex items-center gap-1 bg-zinc-900/90 border border-zinc-800 rounded-md p-0.5"
            title="AI Typing Speed"
          >
            <Gauge className="h-3 w-3 text-zinc-500 ml-1 mr-0.5" />
            {speeds.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeTypingSpeed(s.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
                  typingSpeed === s.id
                    ? "bg-purple-600/30 text-purple-200 border border-purple-500/40"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="text-[10px] uppercase tracking-wider font-mono text-zinc-500">
            {language}
          </span>
          <button
            type="button"
            onClick={onToggleFocus}
            title={isFocused ? "Exit Focus Mode" : "Focus Mode (Coding Only)"}
            className={`p-1 rounded-md border transition cursor-pointer ${
              isFocused
                ? "bg-purple-600/25 border-purple-500/40 text-purple-200"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {isFocused ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language={language}
          value={content}
          theme="vs-dark"
          onMount={handleEditorMount}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
            fontFamily: "var(--font-geist-mono), monospace",
            renderLineHighlight: "all",
            cursorBlinking: "blink",
            cursorStyle: "line",
          }}
        />
      </div>

      {/* Keyboard & Cursor Activity Bar */}
      <div className="h-7 px-3 border-t border-zinc-800/80 bg-[#0b0c12] flex items-center justify-between text-[11px] font-mono text-zinc-400">
        <div className="flex items-center gap-2">
          <Keyboard className="h-3.5 w-3.5 text-purple-400" />
          {isAiEditing && lastKey ? (
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span>Typing:</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-cyan-500/40 text-[10px] text-white shadow-sm">
                {lastKey}
              </kbd>
            </span>
          ) : (
            <span className="text-zinc-500">Editor ready</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span>
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span className="uppercase text-zinc-500">{typingSpeed}</span>
        </div>
      </div>
    </section>
  );
}
