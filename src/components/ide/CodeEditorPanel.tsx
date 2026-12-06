"use client";

import React, { useEffect, useRef, useState } from "react";
import Editor, { BeforeMount, OnChange, OnMount } from "@monaco-editor/react";
import type { Monaco } from "@monaco-editor/react";
import { FileCode2, Sparkles, Gauge, Upload, Keyboard, Maximize2, Minimize2, Pause, Play, Square, Eye, EyeOff, Code2 } from "lucide-react";
import { TypingSpeed, TypingDisplay } from "@/types/agent";
import { HUMAN_TYPING_PRESETS } from "@/lib/humanTyping";
import { configureMonacoLoader } from "@/lib/monacoLoader";
import {
  applyStateToModel,
  getOrCreateModel,
  markModelContent,
  modelUriForPath,
  restoreViewState,
  saveViewState,
} from "@/lib/editorModels";

// Self-hosted Monaco: point the loader at public/monaco/vs (copied
// from the monaco-editor npm package at build time) instead of the
// CDN, so the editor mounts with no external network.
configureMonacoLoader();
import type { MonacoLikeEditor } from "@/lib/keyboardAutomation";

export type TypingRunState = "idle" | "typing" | "paused";

// ---------------------------------------------------------------------------
// Editor settings (persisted in localStorage; the Settings view reuses
// these helpers). One versioned key under the `codebona.editor.*`
// namespace, per-field validation on load, corrupt/unknown values fall
// back to the defaults — the same pattern as
// `codebona:human-mode-settings-v1`.
// ---------------------------------------------------------------------------

export type EditorThemeName = "dark" | "light" | "high-contrast";

export interface EditorSettings {
  /** "dark" -> vs-dark, "light" -> vs, "high-contrast" -> hc-black. */
  theme: EditorThemeName;
  fontSize: number;
  fontFamily: string;
  minimap: boolean;
  wordWrap: "off" | "on";
  lineNumbers: "on" | "off" | "relative";
  tabSize: number;
}

export const EDITOR_SETTINGS_STORAGE_KEY = "codebona.editor.settings.v1";

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  theme: "dark",
  fontSize: 13,
  // JetBrains Mono is the font loaded in the root layout; the old
  // `--font-geist-mono` variable was never defined anywhere, so the
  // editor silently fell back to generic monospace.
  fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
  minimap: false,
  wordWrap: "off",
  lineNumbers: "on",
  tabSize: 2,
};

function isEditorThemeName(v: unknown): v is EditorThemeName {
  return v === "dark" || v === "light" || v === "high-contrast";
}

/** Load persisted editor settings (SSR-safe). Unknown/corrupt values
 *  fall back to the defaults field by field. */
export function loadEditorSettings(): EditorSettings {
  if (typeof window === "undefined") return DEFAULT_EDITOR_SETTINGS;
  try {
    const raw = window.localStorage.getItem(EDITOR_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_EDITOR_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return DEFAULT_EDITOR_SETTINGS;
    }
    const o = parsed as Record<string, unknown>;
    const fontSize =
      typeof o.fontSize === "number" && Number.isFinite(o.fontSize)
        ? Math.min(32, Math.max(8, Math.floor(o.fontSize)))
        : DEFAULT_EDITOR_SETTINGS.fontSize;
    const tabSize =
      typeof o.tabSize === "number" && Number.isFinite(o.tabSize)
        ? Math.min(8, Math.max(1, Math.floor(o.tabSize)))
        : DEFAULT_EDITOR_SETTINGS.tabSize;
    return {
      theme: isEditorThemeName(o.theme) ? o.theme : DEFAULT_EDITOR_SETTINGS.theme,
      fontSize,
      fontFamily:
        typeof o.fontFamily === "string" && o.fontFamily.length > 0
          ? o.fontFamily
          : DEFAULT_EDITOR_SETTINGS.fontFamily,
      minimap:
        typeof o.minimap === "boolean" ? o.minimap : DEFAULT_EDITOR_SETTINGS.minimap,
      wordWrap: o.wordWrap === "on" ? "on" : "off",
      lineNumbers:
        o.lineNumbers === "off" || o.lineNumbers === "relative"
          ? o.lineNumbers
          : "on",
      tabSize,
    };
  } catch {
    return DEFAULT_EDITOR_SETTINGS;
  }
}

/** Persist editor settings. Best-effort; never throws. */
export function saveEditorSettings(settings: EditorSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      EDITOR_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings)
    );
  } catch {
    // Storage full / unavailable — settings simply are not persisted.
  }
}

/** Monaco theme id for a settings theme. */
export function monacoThemeForSettings(theme: EditorThemeName): string {
  return theme === "light" ? "vs" : theme === "high-contrast" ? "hc-black" : "vs-dark";
}

export interface CursorInfo {
  line: number;
  column: number;
  language: string;
}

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
  /** Human Mode: agent types character-by-character like a person. */
  humanModeEnabled: boolean;
  onToggleHumanMode: (enabled: boolean) => void;
  /** Typing display: "invisible" (default) hides every human-typing
      indicator in the code area; "visible" shows them again. The
      typing behaviour underneath is unchanged either way. */
  typingDisplay: TypingDisplay;
  onToggleTypingDisplay: (display: TypingDisplay) => void;
  /** Stop after the current file instead of auto-selecting the next task. */
  stopAfterCurrentFile: boolean;
  onToggleStopAfterCurrentFile: (enabled: boolean) => void;
  /** Current state of an in-progress human typing run. */
  typingRunState: TypingRunState;
  onPauseTyping: () => void;
  onResumeTyping: () => void;
  onStopTyping: () => void;
  /** Last keyboard action performed, shown in the status bar. */
  lastKeyboardAction?: string | null;
  /** Code-only mode setting (on by default during coding): when a
      session is coding, only code is on screen. */
  codeOnlyMode?: boolean;
  /** True while a session is working / on break / paused. */
  isSessionActive?: boolean;
  /** True while the fullscreen code-only view is currently open. */
  codeOnlyActive?: boolean;
  /** Re-enter the code-only view (after Esc left it). */
  onEnterCodeOnly?: () => void;
  /** Called with the Monaco editor instance once it mounts. */
  onEditorMount?: (editor: MonacoLikeEditor) => void;
  /** Path the AI is currently writing to, or null when it is writing
      nothing. When provided it takes precedence over `isAiEditing`
      for the read-only decision. The editor is read-only only while
      the AI writes THIS file; otherwise it is editable. */
  aiWritingPath?: string | null;
  /** Manual edit callback: the user typed in the editor. The panel
      never calls the workspace API itself — the owner updates the
      correct FileNode (and autosave) from this. Editing is only
      enabled when this callback is provided: without it a manual
      edit would live in the model only and be reverted by the next
      sync, so the editor stays read-only instead. */
  onManualEdit?: (path: string, newContent: string) => void;
  /** Real cursor position + language, for the status bar. Fires on
      cursor moves and on file/language switches. */
  onCursorChange?: (info: CursorInfo) => void;
  /** Editor settings (theme, font, minimap, word wrap, line
      numbers, tab size). Defaults to the persisted settings from
      localStorage when omitted; the Settings view reuses
      load/saveEditorSettings. */
  settings?: EditorSettings;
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
  humanModeEnabled,
  onToggleHumanMode,
  typingDisplay,
  onToggleTypingDisplay,
  stopAfterCurrentFile,
  onToggleStopAfterCurrentFile,
  typingRunState,
  onPauseTyping,
  onResumeTyping,
  onStopTyping,
  lastKeyboardAction,
  codeOnlyMode = true,
  isSessionActive = false,
  codeOnlyActive = false,
  onEnterCodeOnly,
  onEditorMount,
  aiWritingPath,
  onManualEdit,
  onCursorChange,
  settings,
}: CodeEditorPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const [editorMounted, setEditorMounted] = useState(false);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [fallbackDismissed, setFallbackDismissed] = useState(false);
  // Persisted editor settings (used when no `settings` prop is passed).
  const [storedSettings] = useState<EditorSettings>(loadEditorSettings);
  const effectiveSettings = settings ?? storedSettings;
  // Path of the file the editor is currently displaying. The <Editor>
  // swaps models itself via its `path` prop; this ref is what the
  // onChange guard and the view-state save use to key the model.
  const displayedPathRef = useRef(filePath);
  // Real Monaco cursor position (status bar + onCursorChange). Before
  // mount this falls back to the content-derived end-of-file position.
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const cursorDisposableRef = useRef<{ dispose(): void } | null>(null);
  const scrollDisposableRef = useRef<{ dispose(): void } | null>(null);
  // Latest props for listeners attached once at mount (avoids stale
  // closures without re-subscribing).
  const onCursorChangeRef = useRef(onCursorChange);
  const onManualEditRef = useRef(onManualEdit);
  const languageRef = useRef(language);
  // Keep the listener refs current after every render (never assign
  // refs during render — React 19 forbids it).
  useEffect(() => {
    onCursorChangeRef.current = onCursorChange;
    onManualEditRef.current = onManualEdit;
    languageRef.current = language;
  });

  // --- Manual-edit vs AI-typing guard -------------------------------
  // AI edits reach the model through ONE path only: the sync effect
  // below, which calls applyStateToModel() (the frozen incremental
  // sync in src/lib/editorSync.ts). That call runs inside
  // `applyingAiEditRef = true ... finally false`, and the model
  // fires onDidChangeModelContent synchronously during applyEdits /
  // setValue — so the onChange handler below sees the flag set and
  // ignores the event. A real user keystroke arrives with the flag
  // clear. The two directions can therefore never echo each other:
  //   AI state -> model:  sync effect, flag set, onChange ignored.
  //   User model -> state: onChange, flag clear, onManualEdit called
  //     AND the model's new content is recorded as the sync base
  //     (markModelContent), so the sync effect that runs after the
  //     state update sees prev.content === content and applies nothing.
  // Never run syncModelContent from inside onDidChangeModelContent —
  // that would be a feedback loop.
  const applyingAiEditRef = useRef(false);

  // Whether the AI is writing THIS file (read-only) or not (editable).
  const aiWritingThisFile =
    aiWritingPath !== undefined ? aiWritingPath === filePath : isAiEditing;
  // Manual editing is only possible when the owner wires onManualEdit;
  // otherwise edits would be lost on the next sync, so stay read-only.
  const manualEditingEnabled = onManualEdit !== undefined;
  const readOnly = aiWritingThisFile || !manualEditingEnabled;

  // Sync the active file's model with React state, incrementally.
  // Runs on every content change (AI keystroke) and on file/language
  // switch. The <Editor> component already swapped the model to the
  // registry model for `filePath` via its `path` prop (and restored
  // its own saved view state); this effect makes sure the registry
  // knows the model and that its content matches state, then restores
  // the registry's saved cursor/scroll on a tab switch.
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const model = getOrCreateModel(monaco, filePath, content, language);
    if (editor.getModel() !== model) editor.setModel(model);
    const switched = filePath !== displayedPathRef.current;
    applyingAiEditRef.current = true;
    try {
      applyStateToModel(model, filePath, content);
    } finally {
      applyingAiEditRef.current = false;
    }
    if (switched) {
      restoreViewState(editor, filePath);
      displayedPathRef.current = filePath;
      const pos = editor.getPosition();
      if (pos) {
        const next = { line: pos.lineNumber, column: pos.column };
        setCursor(next);
        onCursorChangeRef.current?.({
          ...next,
          language: languageRef.current,
        });
      }
    }
  }, [content, filePath, language]);

  // Monaco is self-hosted (public/monaco/vs) and shows its default
  // "Loading..." forever if that request fails. After 15s without a mount,
  // surface a visible error with a retry instead of a silent blank editor.
  useEffect(() => {
    if (editorMounted) return;
    const t = setTimeout(() => setLoadTimedOut(true), 15000);
    return () => clearTimeout(t);
  }, [editorMounted]);

  // Last-chance view-state save on unmount (e.g. code-only mode hides
  // this panel). Cursor/scroll listeners already save continuously,
  // so this is a backstop. Errors are swallowed inside saveViewState.
  useEffect(() => {
    return () => {
      saveViewState(editorRef.current, displayedPathRef.current);
      cursorDisposableRef.current?.dispose();
      scrollDisposableRef.current?.dispose();
    };
  }, []);

  // Cursor position and last-typed key are derived from the content during
  // render — no state updates inside effects are needed for them.
  const lines = content.split("\n");
  const cursorPos = {
    line: Math.max(1, lines.length),
    col: Math.max(1, (lines[lines.length - 1]?.length ?? 0) + 1),
  };
  const lastKey =
    isAiEditing && content.length > 0
      ? (() => {
          const ch = content[content.length - 1];
          return ch === "\n" ? "Enter" : ch === " " ? "Space" : ch === "\t" ? "Tab" : ch;
        })()
      : null;
  // The line being typed right now, shown in the status bar so a
  // watcher can see what is being typed, not just that typing is
  // happening. Truncated to its tail, which is where the caret is.
  const lastLine = lines[lines.length - 1] ?? "";
  const lastLinePreview =
    lastLine.length > 36 ? `…${lastLine.slice(-36)}` : lastLine;

  const speeds: { id: TypingSpeed; label: string }[] = [
    { id: "slow", label: "Slow" },
    { id: "normal", label: "Normal" },
    { id: "fast", label: "Fast" },
  ];

  // Pre-register the model before <Editor> creates its own, so the
  // component reuses the registry model (same URI) instead of making
  // a second model for the same file.
  const handleBeforeMount: BeforeMount = (monaco) => {
    monacoRef.current = monaco;
    getOrCreateModel(monaco, filePath, content, language);
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    const model = getOrCreateModel(monaco, filePath, content, language);
    if (editor.getModel() !== model) editor.setModel(model);
    applyingAiEditRef.current = true;
    try {
      applyStateToModel(model, filePath, content);
    } finally {
      applyingAiEditRef.current = false;
    }
    restoreViewState(editor, filePath);
    displayedPathRef.current = filePath;
    const pos = editor.getPosition();
    if (pos) {
      const next = { line: pos.lineNumber, column: pos.column };
      setCursor(next);
      onCursorChangeRef.current?.({ ...next, language });
    }
    // Keep the registry's view state fresh as the user moves around,
    // so switching tabs (or returning from code-only mode) restores
    // the exact cursor/scroll for this file.
    cursorDisposableRef.current?.dispose();
    scrollDisposableRef.current?.dispose();
    cursorDisposableRef.current = editor.onDidChangeCursorPosition((e) => {
      const next = { line: e.position.lineNumber, column: e.position.column };
      setCursor(next);
      saveViewState(editor, displayedPathRef.current);
      onCursorChangeRef.current?.({
        ...next,
        language: languageRef.current,
      });
    });
    scrollDisposableRef.current = editor.onDidScrollChange(() => {
      saveViewState(editor, displayedPathRef.current);
    });
    // Go to Definition: Monaco's built-in command (F12 works natively
    // too). Exposed as an editor action so it appears in the context
    // menu; the lookup itself is the language service's, not ours.
    try {
      editor.addAction({
        id: "codebona.gotoDefinition",
        label: "Go to Definition",
        contextMenuGroupId: "navigation",
        contextMenuOrder: 1,
        run: (ed) => {
          ed.trigger("codebona", "editor.action.revealDefinition", undefined);
        },
      });
    } catch {
      // Standalone Monaco always supports addAction; ignore if not.
    }
    setEditorMounted(true);
    onEditorMount?.(editor);
  };

  // Manual edits (and ONLY manual edits — see the guard above).
  const handleEditorChange: OnChange = (value) => {
    if (value === undefined) return;
    // AI-applied sync: already in React state, do not echo it back.
    if (applyingAiEditRef.current) return;
    const path = displayedPathRef.current;
    // Record the model's new content as the sync base first, so the
    // sync effect that follows the state update is a no-op instead
    // of re-applying the user's own keystroke.
    markModelContent(path, value);
    onManualEditRef.current?.(path, value);
  };

  // Keep the Monaco cursor following the AI as code is typed, and
  // keep scrolling with it. `revealPosition` scrolls just enough to
  // keep the caret visible (one line at a time as it reaches the
  // edge), instead of `revealPositionInCenterIfOutsideViewport`,
  // which only scrolls once the caret is already off-screen and
  // then jumps the view — part of the "types to half the screen,
  // then starts again" feeling. This only touches the external
  // editor instance — it does not set React state.
  useEffect(() => {
    if (!isAiEditing || !editorRef.current) return;
    editorRef.current.setPosition({
      lineNumber: cursorPos.line,
      column: cursorPos.col,
    });
    editorRef.current.revealPosition({
      lineNumber: cursorPos.line,
      column: cursorPos.col,
    });
  }, [content, isAiEditing, cursorPos.line, cursorPos.col]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onUploadFile(file.name, text);
    e.target.value = "";
  };

  // Status bar shows the real Monaco cursor once mounted; before
  // mount it falls back to the content-derived end-of-file position
  // (which is where the caret is while the AI types).
  const displayCursor = editorMounted
    ? cursor
    : { line: cursorPos.line, column: cursorPos.col };

  return (
    <section className="h-full flex flex-col bg-[#07070b] min-w-0">
      {/* Editor Tab Header — wraps on mobile so the Human Mode
          switch, speed buttons and Pause/Resume/Stop are reachable
          below the `sm` breakpoint instead of hidden (they used to
          be `hidden sm:…`). The filename truncates, the controls
          wrap to a second row, and nothing overflows at 390px. */}
      <div className="min-h-10 px-3 py-1 border-b border-zinc-800/90 bg-[#0b0c12] flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="h-4 w-4 text-purple-400 shrink-0" />
          <span className="text-xs font-mono text-zinc-200 truncate">
            {filePath || "No file selected"}
          </span>
          {/* "AI Writing" is a typing indicator too: it is only shown
              when Typing display is Visible. In Invisible mode the
              code area looks like a normal editor — no pill says
              anything is being typed, even though the code still
              appears key by key underneath. */}
          {isAiEditing && typingDisplay === "visible" && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
              <Sparkles className="h-2.5 w-2.5 animate-pulse" />
              AI Writing
            </span>
          )}
          {/* Live "Human typing" cue — only when Typing display is
              Visible. In Invisible mode (the default) this pill is
              hidden entirely: pulsing dot, the key being pressed
              right now, and the live WPM / speed. */}
          {isAiEditing && typingDisplay === "visible" && typingRunState === "typing" && (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0"
              title="Human Mode — typing like a person, key by key, in this editor only"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Human typing
              {lastKey && (
                <kbd className="px-1 py-px rounded bg-zinc-800 border border-emerald-500/40 text-[10px] text-white font-mono">
                  {lastKey}
                </kbd>
              )}
              <span className="text-emerald-400/80">
                {HUMAN_TYPING_PRESETS[typingSpeed].wpm} WPM
              </span>
            </span>
          )}
          {isAiEditing && typingDisplay === "visible" && typingRunState === "paused" && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
              <Pause className="h-2.5 w-2.5" />
              Typing paused
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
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
            className="flex items-center gap-1 bg-zinc-900/90 border border-zinc-800 rounded-md p-0.5"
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
          {/* Human Mode: types like a person, key by key, instead of
              pasting whole blocks. Simulates typing speed/rhythm in
              this editor only — it does not claim the agent is human. */}
          <button
            type="button"
            role="switch"
            aria-checked={humanModeEnabled}
            aria-label="Human Mode — type like a person"
            title={
              humanModeEnabled
                ? "Human Mode on — the agent types key by key, like a person. Click to turn off and apply code instantly."
                : "Human Mode off — code is applied instantly. Click to type like a person instead."
            }
            onClick={() => onToggleHumanMode(!humanModeEnabled)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
              humanModeEnabled
                ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
            }`}
          >
            <Keyboard className="h-3 w-3" />
            Human Mode {humanModeEnabled ? "On" : "Off"}
          </button>
          {/* Typing display: Invisible (default) hides the "Human
              typing" pill, the live WPM / current key and the Typing
              indicator in the status bar, and the typing keyboard
              steps in the Activity feed — the code still types key
              by key underneath. Visible brings them all back. This
              is a display setting only; it never changes how the
              agent types. */}
          <button
            type="button"
            role="switch"
            aria-checked={typingDisplay === "visible"}
            aria-label="Typing display — show or hide human typing indicators"
            title={
              typingDisplay === "visible"
                ? "Typing indicators are visible — the “Human typing” pill, live WPM and typing steps are shown. Click to hide them."
                : "Typing indicators are hidden — code still types key by key, but nothing announces it. Click to show the indicators again."
            }
            onClick={() =>
              onToggleTypingDisplay(
                typingDisplay === "visible" ? "invisible" : "visible"
              )
            }
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
              typingDisplay === "visible"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
            }`}
          >
            {typingDisplay === "visible" ? (
              <Eye className="h-3 w-3" />
            ) : (
              <EyeOff className="h-3 w-3" />
            )}
            Typing {typingDisplay === "visible" ? "shown" : "hidden"}
          </button>
          {/* Stop after the current file instead of auto-selecting
              the next task. Off by default, so sessions keep going
              to the next task unless the user turns this on. */}
          <button
            type="button"
            role="switch"
            aria-checked={stopAfterCurrentFile}
            aria-label="Stop after current file"
            title={
              stopAfterCurrentFile
                ? "On — the session will stop cleanly (and save) when this file completes. Click to keep going to the next task."
                : "Off — after this file the agent auto-selects the next task. Click to stop after the current file instead."
            }
            onClick={() => onToggleStopAfterCurrentFile(!stopAfterCurrentFile)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
              stopAfterCurrentFile
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200"
            }`}
          >
            <Square className="h-3 w-3" />
            Stop after file {stopAfterCurrentFile ? "On" : "Off"}
          </button>

          {typingRunState !== "idle" && (
            <span className="inline-flex items-center gap-1">
              {typingRunState === "paused" ? (
                <button
                  type="button"
                  onClick={onResumeTyping}
                  title="Resume typing"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition cursor-pointer"
                >
                  <Play className="h-3 w-3" /> Resume typing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseTyping}
                  title="Pause typing"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition cursor-pointer"
                >
                  <Pause className="h-3 w-3" /> Pause typing
                </button>
              )}
              <button
                type="button"
                onClick={onStopTyping}
                title="Stop typing this file"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-rose-300 hover:bg-rose-500/15 transition cursor-pointer"
              >
                <Square className="h-3 w-3" /> Stop typing
              </button>
            </span>
          )}
          <span className="text-[10px] uppercase tracking-wider font-mono text-zinc-500">
            {language}
          </span>
          {/* Re-enter code-only mode after Esc left it: icon-only,
              so the header stays quiet. Only shown while a session
              is coding, code-only is enabled, and the fullscreen
              code view is not already open. */}
          {codeOnlyMode && isSessionActive && !codeOnlyActive && (
            <button
              type="button"
              onClick={onEnterCodeOnly}
              aria-label="Enter code-only mode"
              title="Code-only mode — only code on screen (Esc to exit)"
              className="p-1 rounded-md border bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" />
            </button>
          )}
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
      <div className="relative flex-1 min-h-0 bg-[#1e1e1e]">
        <Editor
          height="100%"
          language={language}
          // One model per file, via its registry URI: @monaco-editor/react
          // reuses the model for this URI (getOrCreateModel, above) and
          // restores its saved view state on tab switches.
          path={modelUriForPath(filePath)}
          // Do NOT let the component dispose the model on unmount: the
          // registry owns it, and the panel unmounts whenever code-only
          // mode hides the normal workspace. Disposal is disposeModel()
          // on tab close, after switching away.
          keepCurrentModel
          // Uncontrolled: the model is synced incrementally by
          // applyStateToModel (src/lib/editorSync.ts). A controlled
          // `value` would replace the whole model on every keystroke
          // and reset the scroll/cursor to the top of a long file.
          defaultValue={content}
          theme={monacoThemeForSettings(effectiveSettings.theme)}
          beforeMount={handleBeforeMount}
          onMount={handleEditorMount}
          onChange={handleEditorChange}
          options={{
            // Editable unless the AI is writing THIS file (or no
            // manual-edit callback is wired — see the guard above).
            readOnly,
            minimap: { enabled: effectiveSettings.minimap },
            fontSize: effectiveSettings.fontSize,
            lineNumbers: effectiveSettings.lineNumbers,
            wordWrap: effectiveSettings.wordWrap,
            tabSize: effectiveSettings.tabSize,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
            fontFamily: effectiveSettings.fontFamily,
            renderLineHighlight: "all",
            cursorBlinking: "blink",
            cursorStyle: "line",
            smoothScrolling: true,
            folding: true,
            matchBrackets: "always",
            bracketPairColorization: { enabled: true },
            autoClosingBrackets: "languageDefined",
            autoClosingQuotes: "languageDefined",
            autoClosingOvertype: "auto",
            guides: { indentation: true, bracketPairs: true },
            multiCursorModifier: "ctrlCmd",
            selectionHighlight: true,
            suggest: { preview: true },
            quickSuggestions: true,
            find: { addExtraSpaceOnTop: false },
          }}
        />
        {loadTimedOut && !editorMounted && !fallbackDismissed && (
          <>
            {(isAiEditing || typingRunState !== "idle") ? (
              // A session is actively typing: a full-screen cover
              // would hide the typed code, so show a dismissible
              // banner at the top instead. The editor area and the
              // status bar below stay visible, and typing continues
              // underneath (the file state is still updated, and the
              // status bar still shows the typing progress).
              <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-500/10 border-b border-amber-500/30 px-3 py-2 text-center backdrop-blur-sm">
                <p className="text-xs text-amber-200">
                  The code editor failed to load —
                  typing continues; your files and session are safe.
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] font-medium text-amber-100 border border-amber-500/40 transition hover:bg-amber-500/30 cursor-pointer"
                >
                  Retry loading the editor
                </button>
                <button
                  type="button"
                  onClick={() => setFallbackDismissed(true)}
                  aria-label="Dismiss editor load warning"
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ) : (
              // No session running: keep the full overlay, but it is
              // dismissible now too, so the user can still see the
              // editor area (and the "Loading…" state) if they want.
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#07070b] px-6 text-center">
                <p className="text-sm font-medium text-zinc-100">
                  The code editor failed to load.
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-zinc-400">
                  The editor is bundled with the app — try reloading the
                  page. Your files and session are unaffected.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="rounded-lg bg-gradient-to-r from-purple-600 to-cyan-600 px-4 py-2 text-xs font-medium text-white transition hover:from-purple-500 hover:to-cyan-500 cursor-pointer"
                  >
                    Retry loading the editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setFallbackDismissed(true)}
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Keyboard & Cursor Activity Bar — in Invisible mode (the
          default) this shows no live typing indicator at all: no
          "Typing:" key, no live WPM, no line being typed, no last
          keyboard action, and no speed label. It looks like a normal
          editor status bar (line/col only). In Visible mode it
          shows the typing state exactly as before. */}
      <div className="h-7 px-3 border-t border-zinc-800/80 bg-[#0b0c12] flex items-center justify-between text-[11px] font-mono text-zinc-400">
        <div className="flex items-center gap-2">
          <Keyboard className="h-3.5 w-3.5 text-purple-400" />
          {typingDisplay === "visible" && isAiEditing && lastKey ? (
            <span className="flex items-center gap-1.5 text-cyan-300 min-w-0">
              <span className="shrink-0">Typing:</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-cyan-500/40 text-[10px] text-white shadow-sm shrink-0">
                {lastKey}
              </kbd>
              <span className="text-zinc-500 shrink-0">
                · {HUMAN_TYPING_PRESETS[typingSpeed].wpm} WPM
              </span>
              {lastLinePreview && (
                <span
                  className="hidden md:inline truncate max-w-64 text-zinc-400"
                  title={lastLine}
                >
                  — {lastLinePreview}
                </span>
              )}
              {lastKeyboardAction && (
                <span className="text-zinc-500 truncate max-w-40">
                  · {lastKeyboardAction}
                </span>
              )}
              {typingRunState === "paused" && (
                <span className="text-amber-300 shrink-0">· paused</span>
              )}
            </span>
          ) : (
            <span className="text-zinc-500">Editor ready</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span>
            Ln {displayCursor.line}, Col {displayCursor.column}
          </span>
          {typingDisplay === "visible" && (
            <span className="uppercase text-zinc-500">{typingSpeed}</span>
          )}
        </div>
      </div>
    </section>
  );
}
