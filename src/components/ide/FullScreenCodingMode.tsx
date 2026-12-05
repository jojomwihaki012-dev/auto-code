"use client";

import React, { useEffect, useRef, useState } from "react";
import Editor, { OnMount } from "@monaco-editor/react";
import { X } from "lucide-react";
import { HUMAN_TYPING_PRESETS } from "@/lib/humanTyping";
import { syncModelContent } from "@/lib/editorSync";
import { configureMonacoLoader } from "@/lib/monacoLoader";
import type { TypingSpeed, TypingDisplay } from "@/types/agent";

// Self-hosted Monaco (see src/lib/monacoLoader.ts): the editor loads
// from public/monaco/vs, not a CDN.
configureMonacoLoader();

export type CodeOnlyTypingRunState = "idle" | "typing" | "paused";

interface FullScreenCodingModeProps {
  isOpen: boolean;
  language: string;
  content: string;
  isAiEditing: boolean;
  onExit: () => void;
  /** Typing speed, for the "Human typing" indicator (Visible only). */
  typingSpeed?: TypingSpeed;
  /** Typing display: "invisible" (default) hides the "Human typing"
      pill; "visible" shows it again. Typing behaviour is unchanged. */
  typingDisplay?: TypingDisplay;
  /** Code-only mode (default off here; the workspace page turns it
      on during coding): while a session is coding, the screen shows
      only code — no panels, headers, pills, badges, status bar or
      any other words. The Monaco editor alone fills the viewport.
      Esc exits back to the normal workspace; Ctrl/Cmd+Alt+P pauses
      or resumes typing and Ctrl/Cmd+Alt+X stops typing. */
  codeOnly?: boolean;
  /** Current state of an in-progress human typing run (code-only
      keyboard shortcuts need it to pause/resume). */
  typingRunState?: CodeOnlyTypingRunState;
  onPauseTyping?: () => void;
  onResumeTyping?: () => void;
  onStopTyping?: () => void;
}

export function FullScreenCodingMode({
  isOpen,
  language,
  content,
  isAiEditing,
  onExit,
  typingSpeed = "normal",
  typingDisplay = "invisible",
  codeOnly = false,
  typingRunState = "idle",
  onPauseTyping,
  onResumeTyping,
  onStopTyping,
}: FullScreenCodingModeProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [editorMounted, setEditorMounted] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const fallbackRef = useRef<HTMLPreElement | null>(null);
  // Last content applied to the Monaco model — the model is synced
  // incrementally (src/lib/editorSync.ts) so typing a long file
  // never resets the scroll/cursor to the top. This component gets
  // no file path, so one key covers the session; switching files
  // still works because the diff then replaces the whole content,
  // and the caret effect below scrolls to the end.
  const lastAppliedRef = useRef<{ path: string; content: string } | null>(
    null
  );
  const FILE_KEY = "fullscreen";

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
    lastAppliedRef.current = syncModelContent(
      editor.getModel(),
      lastAppliedRef.current,
      FILE_KEY,
      content
    );
    setEditorMounted(true);
    editor.focus();
  };

  useEffect(() => {
    lastAppliedRef.current = syncModelContent(
      editorRef.current?.getModel() ?? null,
      lastAppliedRef.current,
      FILE_KEY,
      content
    );
  }, [content]);

  // Monaco is self-hosted now, but a failed load must still not
  // leave a blank screen (and must not show any words): after a
  // short wait with no mount, the code is shown as plain text
  // instead — still only code on screen. In normal mode the
  // default "Loading..." is kept. The page remounts this component
  // (via `key`) each time it opens, so this state is fresh per session.
  useEffect(() => {
    if (!isOpen || !codeOnly || editorMounted) return;
    const t = setTimeout(() => setLoadTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, [isOpen, codeOnly, editorMounted]);

  // Keep the plain-text fallback scrolled to the end of the code as
  // it is typed, the way the Monaco caret follows the typing.
  useEffect(() => {
    if (!loadTimedOut || editorMounted) return;
    const el = fallbackRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [content, loadTimedOut, editorMounted]);

  // No wake lock here any more: the workspace page owns the Screen
  // Wake Lock for the whole session (src/lib/keepAlive.ts), so it
  // is held whether or not the code-only fullscreen view is open.
  // Holding a second lock here would only duplicate it.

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

  // Esc exits code-only / full-screen coding mode. In code-only mode
  // Ctrl/Cmd+Alt+P pauses or resumes typing and Ctrl/Cmd+Alt+X stops
  // typing — the only controls, since there are no buttons with
  // words on screen. Capture phase, so the shortcuts work even while
  // the Monaco editor has focus.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onExit();
        return;
      }
      if (!codeOnly) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.altKey && (e.key === "p" || e.key === "P")) {
        e.preventDefault();
        if (typingRunState === "paused") onResumeTyping?.();
        else onPauseTyping?.();
      } else if (mod && e.altKey && (e.key === "x" || e.key === "X")) {
        e.preventDefault();
        onStopTyping?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, codeOnly, onExit, typingRunState, onPauseTyping, onResumeTyping, onStopTyping]);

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
    // Scroll just enough to keep the caret visible (one line at a
    // time as it reaches the edge), so typing flows continuously
    // down a long file instead of jumping.
    editorRef.current.revealPosition({ lineNumber, column });
  }, [isOpen, content, isAiEditing]);

  if (!isOpen) return null;

  const lastKey =
    content.length > 0
      ? (() => {
          const ch = content[content.length - 1];
          return ch === "\n"
            ? "Enter"
            : ch === " "
              ? "Space"
              : ch === "\t"
                ? "Tab"
                : ch;
        })()
      : null;

  // In code-only mode the editor must not show any words of its own:
  // no hover/parameter hints, no suggestion popups, no context menu,
  // no word-based suggestions — and no "Loading..." text while it
  // loads. Line numbers are numbers, not words, so they stay.
  const editorOptions: React.ComponentProps<typeof Editor>["options"] = {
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
    ...(codeOnly
      ? {
          hover: { enabled: false },
          parameterHints: { enabled: false },
          quickSuggestions: false,
          suggestOnTriggerCharacters: false,
          wordBasedSuggestions: "off" as const,
          contextmenu: false,
        }
      : {}),
  };

  return (
    <div className="group fixed inset-0 z-50 h-dvh w-screen flex flex-col bg-[#1e1e1e] overflow-hidden m-0 p-0">
      {/* Live "Human typing" cue — only when Typing display is
          Visible AND this is not code-only mode. In code-only mode
          (and in Invisible mode, the default) no pill is shown at
          all: the code still types key by key underneath, but
          nothing in the full-screen view announces it. */}
      {isAiEditing && typingDisplay === "visible" && !codeOnly && (
        <div
          className="fixed top-2 left-3 z-50 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
          title="Human Mode — typing like a person, key by key, in this app's own editor"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Human typing
          {lastKey && (
            <kbd className="px-1.5 py-px rounded bg-zinc-800 border border-emerald-500/40 text-[10px] text-white font-mono">
              {lastKey}
            </kbd>
          )}
          <span className="text-emerald-400/80">
            {HUMAN_TYPING_PRESETS[typingSpeed].wpm} WPM ·{" "}
            {HUMAN_TYPING_PRESETS[typingSpeed].label}
          </span>
        </div>
      )}
      {/* Exit control. In code-only mode it is icon-only and appears
          only on hover/focus — no visible text on screen, with an
          aria-label so it is never a trap. Outside code-only mode
          it keeps the old "Esc" text button. */}
      {codeOnly ? (
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit code-only mode"
          title="Exit code-only mode (Esc)"
          className="fixed top-2 right-3 z-50 p-2 rounded-md text-zinc-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-zinc-900/80 hover:text-zinc-100 border border-transparent hover:border-zinc-800 transition cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={onExit}
          title="Exit Coding Mode (Esc)"
          className="fixed top-2 right-3 z-50 px-2 py-1 rounded text-[11px] font-mono bg-zinc-900/70 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 border border-zinc-800/80 transition cursor-pointer"
        >
          Esc
        </button>
      )}
      <div className="relative flex-1 min-h-0 w-full">
        <Editor
          height="100%"
          width="100%"
          language={language}
          // Uncontrolled: synced incrementally by syncModelContent
          // (see above) so long files don't reset to the top.
          defaultValue={content}
          theme="vs-dark"
          onMount={handleEditorMount}
          // In code-only mode the loading state is wordless (an
          // empty element) instead of the default "Loading..." text.
          loading={codeOnly ? <span aria-hidden="true" /> : undefined}
          options={editorOptions}
        />
        {/* Code-only fallback: if Monaco never mounts, show the code
            itself as plain text after a short wait — still only code
            on screen, and it keeps scrolling to the end as typing
            continues. */}
        {codeOnly && loadTimedOut && !editorMounted && (
          <pre
            ref={fallbackRef}
            aria-label="Code"
            className="absolute inset-0 overflow-auto bg-[#1e1e1e] text-zinc-200 font-mono text-[14px] leading-6 p-3 m-0 whitespace-pre"
          >
            {content}
          </pre>
        )}
      </div>
    </div>
  );
}
