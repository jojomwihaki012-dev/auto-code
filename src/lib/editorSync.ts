/**
 * Incremental Monaco model sync.
 *
 * Why this exists: the editor used to be a controlled component
 * (`value={content}`), so every keystroke replaced the whole model
 * with `setValue` — which resets the editor's scroll position and
 * cursor to the top. On a long file that looked like typing ran to
 * about half the screen and then "started again" from the top.
 *
 * Now the model is updated incrementally instead: each content
 * change is turned into a single minimal edit (common prefix /
 * suffix diff), applied with `model.applyEdits`. That preserves the
 * scroll position, the undo stack and the caret, so typing scrolls
 * smoothly down a long file instead of jumping back to the top.
 * Switching files still replaces the whole model (via `setValue`),
 * which is the correct behaviour there.
 */

export interface ModelEdit {
  /** Character offsets in the previous text. */
  startOffset: number;
  endOffset: number;
  /** 1-based Monaco range covering [startOffset, endOffset). */
  range: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  };
  /** Replacement text for that range. */
  text: string;
}

/** Convert a 0-based character offset to a 1-based Monaco position. */
export function offsetToPosition(
  text: string,
  offset: number
): { lineNumber: number; column: number } {
  const clamped = Math.max(0, Math.min(offset, text.length));
  let lineNumber = 1;
  let lineStart = 0;
  for (let i = 0; i < clamped; i++) {
    if (text[i] === "\n") {
      lineNumber += 1;
      lineStart = i + 1;
    }
  }
  return { lineNumber, column: clamped - lineStart + 1 };
}

/**
 * Minimal single edit turning `prev` into `next`, or `null` when
 * they are identical. Pure and deterministic, so it can be verified
 * without a browser: applying the edit to `prev` must give `next`.
 */
export function computeModelEdit(prev: string, next: string): ModelEdit | null {
  if (prev === next) return null;

  let prefix = 0;
  const maxPrefix = Math.min(prev.length, next.length);
  while (prefix < maxPrefix && prev[prefix] === next[prefix]) prefix += 1;

  let suffix = 0;
  const maxSuffix = Math.min(
    prev.length - prefix,
    next.length - prefix
  );
  while (
    suffix < maxSuffix &&
    prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const startOffset = prefix;
  const endOffset = prev.length - suffix;
  const start = offsetToPosition(prev, startOffset);
  const end = offsetToPosition(prev, endOffset);
  return {
    startOffset,
    endOffset,
    range: {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
    },
    text: next.slice(prefix, next.length - suffix),
  };
}

/** Apply a computed edit to `prev` (test helper — must equal `next`). */
export function applyModelEdit(prev: string, edit: ModelEdit): string {
  return (
    prev.slice(0, edit.startOffset) + edit.text + prev.slice(edit.endOffset)
  );
}

/** Minimal structural type for a Monaco text model. */
export interface MonacoModelLike {
  getValue(): string;
  setValue(value: string): void;
  applyEdits(
    edits: { range: ModelEdit["range"]; text: string }[]
  ): void;
}

/**
 * Sync a Monaco model with `content` without resetting the view
 * (see the note at the top of this file). Returns the new
 * "last applied" state to store in a ref, or the previous state
 * when there is no model yet.
 */
export function syncModelContent(
  model: MonacoModelLike | null,
  prev: { path: string; content: string } | null,
  filePath: string,
  content: string
): { path: string; content: string } | null {
  if (!model) return prev;
  if (!prev || prev.path !== filePath) {
    // File switched (or first mount): replace the whole model.
    if (model.getValue() !== content) model.setValue(content);
    return { path: filePath, content };
  }
  if (prev.content === content) return prev;
  const edit = computeModelEdit(prev.content, content);
  if (edit) model.applyEdits([edit]);
  return { path: filePath, content };
}
