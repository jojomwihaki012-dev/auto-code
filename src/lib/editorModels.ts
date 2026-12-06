/**
 * Editor model registry — one Monaco text model per open file.
 *
 * Why this exists: @monaco-editor/react creates one implicit model per
 * <Editor> from `defaultValue`. With tabs, every file needs its own
 * model (with its own URI, undo stack and per-model "last applied"
 * record for the incremental sync in src/lib/editorSync.ts), and
 * models for closed tabs must be disposed or they leak.
 *
 * Ownership contract (see the VS Code spec §10.5 risk #1):
 * - The registry is a *view* of the React `files` state, never a
 *   second source of truth. The typing loop in the workspace page is
 *   the only writer of file content; the registry only mirrors it.
 * - `CodeEditorPanel` passes `path={modelUriForPath(filePath)}` and
 *   `keepCurrentModel` to <Editor>, so @monaco-editor/react reuses
 *   the registry's model (via `monaco.editor.getModel(uri)`) instead
 *   of creating/disposing its own on every mount/unmount. Without
 *   `keepCurrentModel` the component would dispose the model when
 *   the panel unmounts (e.g. when code-only mode hides the normal
 *   workspace), destroying the undo history.
 * - Only dispose a model that no mounted editor is currently
 *   displaying. The integrator must switch the active tab away
 *   first; disposing the displayed model mid-typing would make the
 *   next `syncModelContent` call a silent no-op and the typed text
 *   would stop appearing. `disposeModel` does not check this — it
 *   cannot know which model an editor is showing — so the caller
 *   owns the ordering.
 * - The fullscreen code-only editor (FullScreenCodingMode) is frozen
 *   in Phase 1 and keeps its own instance/key; it never shares a
 *   registry model, so nothing here disposes a model it uses.
 */
"use client";

import type * as monaco from "monaco-editor";
import type { Monaco } from "@monaco-editor/react";
import { syncModelContent } from "./editorSync";

/** URI scheme/authority for registry models. */
export const MODEL_URI_SCHEME = "in-memory";
export const MODEL_URI_AUTHORITY = "model";

/** The model URI for a workspace-relative file path. */
export function modelUriForPath(path: string): string {
  return `${MODEL_URI_SCHEME}://${MODEL_URI_AUTHORITY}/${encodeURI(path)}`;
}

/**
 * Monaco language id for a file path, from its extension. Covers the
 * languages the editor offers modes for (.ts .tsx .js .jsx .html .css
 * .scss .json .md .py .java .php .sql .yaml .yml .xml .svg .txt) plus
 * .sh, matching the workspace page's detectLanguage() for the shared
 * extensions. Unknown extensions fall back to "plaintext".
 */
export function languageForPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    html: "html",
    css: "css",
    scss: "scss",
    json: "json",
    md: "markdown",
    py: "python",
    java: "java",
    php: "php",
    sql: "sql",
    yaml: "yaml",
    yml: "yaml",
    xml: "xml",
    svg: "xml",
    txt: "plaintext",
    sh: "shell",
  };
  return map[ext] ?? "plaintext";
}

interface ModelEntry {
  model: monaco.editor.ITextModel;
  /** Last content applied to this model (the `prev` for syncModelContent). */
  lastApplied: { path: string; content: string } | null;
  /** Last saved cursor/scroll state for this file, if any. */
  viewState: monaco.editor.ICodeEditorViewState | null;
}

/** Registry: workspace-relative path -> entry. Module-level, so it
 *  survives the panel unmounting (code-only mode) and remounting. */
const models = new Map<string, ModelEntry>();

function entryFor(path: string): ModelEntry | undefined {
  const entry = models.get(path);
  if (!entry) return undefined;
  if (entry.model.isDisposed()) {
    // Disposed out from under us (e.g. a component unmount without
    // keepCurrentModel). Drop the stale entry so the next access
    // recreates the model instead of touching a dead one.
    models.delete(path);
    return undefined;
  }
  return entry;
}

/**
 * Get the model for `path`, creating it (with `content` and
 * `language`) when it does not exist yet. Reuses a model
 * @monaco-editor/react created first for the same URI, and never
 * creates two models for one path (Monaco throws on a duplicate URI).
 * If the model already exists its language is updated when it
 * differs; its content is left alone — content sync is
 * applyStateToModel()'s job, not this one.
 */
export function getOrCreateModel(
  monacoInstance: Monaco,
  path: string,
  content: string,
  language?: string
): monaco.editor.ITextModel {
  const lang = language ?? languageForPath(path);
  const existing = entryFor(path);
  if (existing) {
    if (existing.model.getLanguageId() !== lang) {
      monacoInstance.editor.setModelLanguage(existing.model, lang);
    }
    return existing.model;
  }
  const uri = monacoInstance.Uri.parse(modelUriForPath(path));
  const adopted = monacoInstance.editor.getModel(uri);
  if (adopted) {
    // Created by @monaco-editor/react (via the `path` prop) before
    // the registry saw this file. Adopt it instead of duplicating.
    if (adopted.getLanguageId() !== lang) {
      monacoInstance.editor.setModelLanguage(adopted, lang);
    }
    models.set(path, { model: adopted, lastApplied: null, viewState: null });
    return adopted;
  }
  const model = monacoInstance.editor.createModel(content, lang, uri);
  models.set(path, { model, lastApplied: null, viewState: null });
  return model;
}

/** The registry model for `path`, or null when there is none. */
export function getModel(path: string): monaco.editor.ITextModel | null {
  return entryFor(path)?.model ?? null;
}

/** True when the registry holds a live model for `path`. */
export function hasModel(path: string): boolean {
  return entryFor(path) !== undefined;
}

/** Workspace-relative paths that currently have a live model. */
export function listModelPaths(): string[] {
  return [...models.keys()].filter((p) => entryFor(p) !== undefined);
}

/** Last content applied to the model for `path` (the `prev` for
 *  src/lib/editorSync.ts), or null when nothing has been applied. */
export function getLastApplied(
  path: string
): { path: string; content: string } | null {
  return entryFor(path)?.lastApplied ?? null;
}

export function setLastApplied(
  path: string,
  lastApplied: { path: string; content: string } | null
): void {
  const entry = entryFor(path);
  if (entry) entry.lastApplied = lastApplied;
}

/**
 * Sync a registry model with the React-state content for its file,
 * using the frozen incremental sync (prefix/suffix diff +
 * applyEdits; setValue only on file switch / first mount). Returns
 * the model. The per-model lastApplied record is updated, so each
 * file's sync is independent of the other tabs.
 */
export function applyStateToModel(
  model: monaco.editor.ITextModel,
  path: string,
  content: string
): monaco.editor.ITextModel {
  const entry = entryFor(path);
  const next = syncModelContent(
    model,
    entry?.lastApplied ?? null,
    path,
    content
  );
  if (entry && next) entry.lastApplied = next;
  return model;
}

/**
 * Record that the model for `path` already holds `content` — used by
 * the manual-edit path: the user typed in the editor, so the model
 * already contains the new text. Without this, the next sync effect
 * would compute a diff from the old base and re-apply the user's own
 * edit on top of a model that already has it.
 */
export function markModelContent(path: string, content: string): void {
  const entry = entryFor(path);
  if (entry) entry.lastApplied = { path, content };
}

/**
 * Dispose the model for `path` (tab closed) and drop its registry
 * entry, including its saved view state. Returns true when a live
 * model was disposed.
 *
 * CALLER CONTRACT: only dispose a model no mounted editor is
 * currently displaying — switch the active tab away first. Disposing
 * the displayed model leaves the editor holding a dead model.
 */
export function disposeModel(path: string): boolean {
  const entry = models.get(path);
  models.delete(path);
  if (!entry) return false;
  if (!entry.model.isDisposed()) entry.model.dispose();
  return true;
}

/** Dispose every registered model (full teardown). Same contract as
 *  disposeModel: call only when no editor is displaying any of them. */
export function disposeAllModels(): void {
  for (const path of [...models.keys()]) disposeModel(path);
}

/** Minimal structural type for the editor view-state methods, so the
 *  registry does not depend on the full editor type. */
export interface ViewStateEditor {
  saveViewState(): monaco.editor.ICodeEditorViewState | null;
  restoreViewState(
    state: monaco.editor.ICodeEditorViewState | null
  ): void;
}

/**
 * Save the editor's current cursor/scroll state for `path` into the
 * registry. Call on cursor/scroll changes and on unmount; the state
 * is restored when the file becomes active again.
 */
export function saveViewState(
  editor: ViewStateEditor | null,
  path: string
): void {
  if (!editor) return;
  const entry = entryFor(path);
  if (!entry) return;
  try {
    entry.viewState = editor.saveViewState();
  } catch {
    // View state is best-effort; never break typing for it.
  }
}

/**
 * Restore the saved cursor/scroll state for `path` into the editor.
 * Returns true when a state was restored. No-op when nothing was
 * saved for this path (first open). @monaco-editor/react also keeps
 * its own per-path view state while the editor stays mounted; this
 * registry copy covers remounts (e.g. returning from code-only mode).
 */
export function restoreViewState(
  editor: ViewStateEditor | null,
  path: string
): boolean {
  if (!editor) return false;
  const state = entryFor(path)?.viewState;
  if (!state) return false;
  try {
    editor.restoreViewState(state);
    return true;
  } catch {
    return false;
  }
}
