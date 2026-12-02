"use client";

import React, { useRef } from "react";
import Editor from "@monaco-editor/react";
import { FileCode2, Sparkles, Gauge, Upload } from "lucide-react";
import { TypingSpeed } from "@/types/agent";

interface CodeEditorPanelProps {
  filePath: string;
  language: string;
  content: string;
  isAiEditing: boolean;
  typingSpeed: TypingSpeed;
  onChangeTypingSpeed: (speed: TypingSpeed) => void;
  onUploadFile: (fileName: string, content: string) => void;
}

export function CodeEditorPanel({
  filePath,
  language,
  content,
  isAiEditing,
  typingSpeed,
  onChangeTypingSpeed,
  onUploadFile,
}: CodeEditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speeds: { id: TypingSpeed; label: string }[] = [
    { id: "slow", label: "Slow" },
    { id: "normal", label: "Normal" },
    { id: "fast", label: "Fast" },
  ];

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
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="flex-1 min-h-0">
        <Editor
          height="100%"
          language={language}
          value={content}
          theme="vs-dark"
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
            fontFamily: "var(--font-geist-mono), monospace",
            renderLineHighlight: "line",
          }}
        />
      </div>
    </section>
  );
}
