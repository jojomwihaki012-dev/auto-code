"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Braces,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Coffee,
  Database,
  File,
  FileCode,
  FileCode2,
  FileCog,
  FileImage,
  FileJson,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { FileNode } from "@/types/agent";

/* ------------------------------------------------------------------ */
/* Pure tree helpers (exported so the integrator can wire them to the  */
/* real workspace state / save flow in page.tsx). No fetch, no side    */
/* effects: every helper takes a tree and returns a new tree.          */
/* ------------------------------------------------------------------ */

/** Language id for a file name, matching detectLanguage() in page.tsx. */
export function detectLanguageForFile(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    html: "html",
    css: "css",
    scss: "css",
    json: "json",
    md: "markdown",
    yml: "yaml",
    yaml: "yaml",
    xml: "xml",
    sql: "sql",
    sh: "shell",
  };
  return map[ext] || "plaintext";
}

/** Join a parent path and a single-segment name into a relative path. */
export function joinPath(parentPath: string, name: string): string {
  return parentPath ? `${parentPath}/${name}` : name;
}

/** Parent path of a relative path ("" for a top-level node). */
export function parentPathOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

/** Conventional node id for a path, matching upsertFileInTree(). */
export function buildNodeId(path: string, type: "file" | "folder"): string {
  return `${type}-${path}`;
}

/**
 * Validate a relative workspace path. Returns an error message or null.
 * Rejects absolute paths, ".." traversal, "." and empty segments.
 */
export function validateRelativePath(path: string): string | null {
  if (!path || !path.trim()) return "Path cannot be empty.";
  if (path.startsWith("/") || path.startsWith("\\") || /^[A-Za-z]:/.test(path)) {
    return "Absolute paths are not allowed.";
  }
  if (path.includes("\\")) return "Path cannot contain backslashes.";
  const segments = path.split("/");
  if (segments.some((s) => s === "")) return "Path cannot contain empty segments.";
  if (segments.some((s) => s === "." || s === "..")) {
    return 'Path cannot contain "." or "..".';
  }
  return null;
}

/**
 * Validate a single file/folder name (one path segment).
 * Returns an error message or null. `siblingNames` are the names already
 * present in the target folder; a case-insensitive clash is rejected.
 */
export function validateFileName(
  name: string,
  siblingNames: readonly string[] = [],
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Name cannot be empty.";
  if (trimmed.includes("/") || trimmed.includes("\\")) {
    return "Name cannot contain / or \\ — create nested folders one at a time.";
  }
  if (trimmed === "." || trimmed === ".." || trimmed.includes("..")) {
    return 'Name cannot be "." or "..".';
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return "Name cannot contain control characters.";
  }
  if (siblingNames.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
    return `"${trimmed}" already exists in this folder.`;
  }
  return null;
}

/**
 * Extension of a file name, dot included (".txt" for "notes.txt").
 * "" when the name has no extension: a leading dot (".gitignore") is
 * not an extension, and neither is a trailing dot ("notes.").
 */
export function fileExtensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot);
}

/**
 * Normalise a name typed into the rename box for a file.
 *
 * The rename box opens with the full name selected, so the input
 * value is exactly what the user typed. This then only has to cover
 * the stem-only case and keep everything else verbatim:
 * - typed name ends with the original extension (same case) → it is
 *   already exact ("smoke-renamed.txt" stays exactly that, as does
 *   "my.file.txt"); the strip-and-re-append is an identity, kept so
 *   a doubled suffix can never slip through.
 * - typed name has no dot after its first character (stem only) →
 *   keep the original extension: "smoke-renamed" → "smoke-renamed.txt".
 * - anything else is kept verbatim, so renaming across extensions
 *   works ("notes.txt" → "notes.md") and a leading-dot name such as
 *   ".hidden" is never given an extension it did not ask for.
 * Folders never go through this: they have no extension to keep.
 */
export function normalizeRenameName(
  typedName: string,
  originalName: string,
): string {
  const name = typedName.trim();
  const ext = fileExtensionOf(originalName);
  if (!ext || !name) return name;
  if (name.length > ext.length && name.endsWith(ext)) {
    return name.slice(0, name.length - ext.length) + ext;
  }
  const hasDotAfterFirst = name.slice(1).includes(".");
  if (!hasDotAfterFirst && !name.startsWith(".")) return `${name}${ext}`;
  return name;
}

/** Find a node anywhere in the tree by its relative path. */
export function findNodeByPath(nodes: FileNode[], path: string): FileNode | null {
  for (const node of nodes) {
    if (node.path === path) return node;
    if (node.type === "folder" && node.children) {
      const found = findNodeByPath(node.children, path);
      if (found) return found;
    }
  }
  return null;
}

/** Names of the direct children of a folder ("" = workspace root). */
export function getSiblingNames(nodes: FileNode[], parentPath: string): string[] {
  if (!parentPath) return nodes.map((n) => n.name);
  const parent = findNodeByPath(nodes, parentPath);
  return parent?.children?.map((n) => n.name) ?? [];
}

/** Build a new file node under `parentPath` (empty content, detected language). */
export function createFileNode(parentPath: string, name: string): FileNode {
  const path = joinPath(parentPath, name);
  return {
    id: buildNodeId(path, "file"),
    name,
    path,
    type: "file",
    language: detectLanguageForFile(name),
    content: "",
    // First content revision: the save guard (mergeFilesForSave)
    // treats a file without a rev as rev 0, so a brand-new file
    // always counts as newer than any stale snapshot of it.
    rev: 1,
  };
}

/** Build a new empty folder node under `parentPath`. */
export function createFolderNode(parentPath: string, name: string): FileNode {
  const path = joinPath(parentPath, name);
  return {
    id: buildNodeId(path, "folder"),
    name,
    path,
    type: "folder",
    children: [],
    isOpen: true,
  };
}

/** Return a new tree with `node` inserted under `parentPath` ("" = root). */
export function insertNode(
  nodes: FileNode[],
  parentPath: string,
  node: FileNode,
): FileNode[] {
  if (!parentPath) return [...nodes, node];
  return nodes.map((n) => {
    if (n.type === "folder" && n.path === parentPath) {
      return { ...n, children: [...(n.children ?? []), node] };
    }
    if (n.type === "folder" && n.children) {
      return { ...n, children: insertNode(n.children, parentPath, node) };
    }
    return n;
  });
}

/**
 * Return a new tree with the node at `oldPath` renamed to `newPath`.
 * Renaming a folder rewrites every descendant path (and id) with it.
 */
export function renameNode(
  nodes: FileNode[],
  oldPath: string,
  newPath: string,
): FileNode[] {
  const newName = newPath.split("/").pop() ?? newPath;
  const rewrite = (node: FileNode): FileNode => {
    if (node.path === oldPath) {
      const renamed: FileNode = {
        ...node,
        name: newName,
        path: newPath,
        id: buildNodeId(newPath, node.type),
      };
      if (renamed.type === "folder" && renamed.children) {
        renamed.children = renamed.children.map((c) => rewriteDescendant(c, oldPath, newPath));
      }
      return renamed;
    }
    if (node.type === "folder" && node.children) {
      return { ...node, children: node.children.map(rewrite) };
    }
    return node;
  };
  return nodes.map(rewrite);
}

function rewriteDescendant(node: FileNode, oldPrefix: string, newPrefix: string): FileNode {
  const path = node.path.startsWith(`${oldPrefix}/`)
    ? `${newPrefix}${node.path.slice(oldPrefix.length)}`
    : node.path;
  const next: FileNode = { ...node, path, id: buildNodeId(path, node.type) };
  if (next.type === "folder" && next.children) {
    next.children = next.children.map((c) => rewriteDescendant(c, oldPrefix, newPrefix));
  }
  return next;
}

/** Return a new tree with the node at `path` (and its subtree) removed. */
export function removeNode(nodes: FileNode[], path: string): FileNode[] {
  return nodes
    .filter((n) => n.path !== path)
    .map((n) =>
      n.type === "folder" && n.children
        ? { ...n, children: removeNode(n.children, path) }
        : n,
    );
}

/** All folder paths in the tree (used to keep new folders expanded). */
export function collectFolderPaths(nodes: FileNode[]): string[] {
  const out: string[] = [];
  const walk = (list: FileNode[]) => {
    for (const n of list) {
      if (n.type === "folder") {
        out.push(n.path);
        if (n.children) walk(n.children);
      }
    }
  };
  walk(nodes);
  return out;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export interface FileExplorerProps {
  files: FileNode[];
  selectedPath: string;
  /** Path the AI session is currently typing into (null when idle). */
  aiEditingPath?: string | null;
  /** Select a file (existing selection mechanism; also opens it in the editor). */
  onSelectFile: (path: string) => void;
  /** Open a file in an editor tab. Defaults to onSelectFile. */
  onOpenFile?: (path: string) => void;
  /** Paths with unsaved changes — shown with a dot. Accepts an array or a Set. */
  dirtyPaths?: readonly string[] | ReadonlySet<string>;
  /** Create a file under `parentPath` ("" = workspace root). */
  onCreateFile?: (parentPath: string, name: string) => void;
  /** Create a folder under `parentPath` ("" = workspace root). */
  onCreateFolder?: (parentPath: string, name: string) => void;
  /** Rename a file/folder from `oldPath` to `newPath` (same parent). */
  onRename?: (oldPath: string, newPath: string) => void;
  /** Delete the file/folder at `path`. */
  onDelete?: (path: string, isFolder: boolean) => void;
}

type InlineOp =
  | { mode: "create-file" | "create-folder"; parentPath: string; targetPath: null }
  | { mode: "rename"; parentPath: string; targetPath: string };

type InlineState = InlineOp & {
  value: string;
  error: string | null;
};

interface ContextMenuState {
  x: number;
  y: number;
  path: string; // "" = workspace root / empty area
  isFolder: boolean;
}

const VSCODE_BG = "#252526";
const VSCODE_BORDER = "#3c3c3c";
const VSCODE_TEXT = "#cccccc";
const VSCODE_SECONDARY = "#858585";
const VSCODE_ACCENT = "#007acc";

function getFileIcon(name: string) {
  const iconClass = "h-3.5 w-3.5 shrink-0";
  const lower = name.toLowerCase();
  if (lower.endsWith(".json")) return <FileJson className={`${iconClass} text-amber-400`} />;
  if (lower.endsWith(".md")) return <FileText className={`${iconClass} text-zinc-400`} />;
  if (lower.endsWith(".txt")) return <FileText className={`${iconClass} text-zinc-400`} />;
  if (lower.endsWith(".css")) return <FileCode2 className={`${iconClass} text-cyan-400`} />;
  if (lower.endsWith(".scss")) return <FileCode2 className={`${iconClass} text-pink-400`} />;
  if (lower.endsWith(".html")) return <FileCode className={`${iconClass} text-orange-400`} />;
  if (lower.endsWith(".xml")) return <FileCode className={`${iconClass} text-orange-300`} />;
  if (lower.endsWith(".svg")) return <FileImage className={`${iconClass} text-violet-400`} />;
  if (lower.endsWith(".ts") || lower.endsWith(".tsx"))
    return <FileCode2 className={`${iconClass} text-blue-400`} />;
  if (lower.endsWith(".js") || lower.endsWith(".jsx"))
    return <FileCode2 className={`${iconClass} text-yellow-400`} />;
  if (lower.endsWith(".py")) return <FileCode2 className={`${iconClass} text-green-400`} />;
  if (lower.endsWith(".java")) return <Coffee className={`${iconClass} text-orange-400`} />;
  if (lower.endsWith(".php")) return <FileCode2 className={`${iconClass} text-indigo-400`} />;
  if (lower.endsWith(".sql")) return <Database className={`${iconClass} text-sky-400`} />;
  if (lower.endsWith(".yaml") || lower.endsWith(".yml"))
    return <FileCog className={`${iconClass} text-emerald-300`} />;
  if (lower.endsWith(".sh")) return <FileCode className={`${iconClass} text-zinc-300`} />;
  if (lower.endsWith(".lock")) return <Braces className={`${iconClass} text-zinc-500`} />;
  return <File className={`${iconClass} text-purple-400`} />;
}

/** Folders first, then files, alphabetical (case-insensitive) — display only. */
function sortNodes(nodes: FileNode[]): FileNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });
}

export function FileExplorer({
  files,
  selectedPath,
  aiEditingPath = null,
  onSelectFile,
  onOpenFile,
  dirtyPaths,
  onCreateFile,
  onCreateFolder,
  onRename,
  onDelete,
}: FileExplorerProps) {
  const openFile = onOpenFile ?? onSelectFile;
  const dirtySet = useMemo(
    () => new Set<string>(Array.isArray(dirtyPaths) ? dirtyPaths : dirtyPaths ?? []),
    [dirtyPaths],
  );

  // Folders default open; only collapsed paths are tracked, so folders that
  // appear later (e.g. created by the AI) start open too.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [inline, setInline] = useState<InlineState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    path: string;
    name: string;
    isFolder: boolean;
  } | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  // Guards against double-commit: Enter commits, then the input unmounting
  // fires blur, which must not commit a second time.
  const inlineCommittedRef = useRef(false);
  // Identity of the inline editor the focus effect already ran for.
  // The effect below must run ONCE when an inline editor opens: the
  // input is controlled, so every keystroke creates a new `inline`
  // object and re-runs an effect that depends on it — and re-running
  // setSelectionRange(0, dot) after each keystroke made every new
  // character replace the selected stem, so typing "smoke-renamed.txt"
  // ended up as "t.txt". Keying on mode+target+parent makes the
  // effect a no-op for keystrokes in the same editor.
  const inlineFocusKeyRef = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const toggleFolder = useCallback((path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const collapseAll = useCallback(() => {
    setCollapsed(new Set(collectFolderPaths(files)));
  }, [files]);

  const startCreate = useCallback(
    (kind: "create-file" | "create-folder", parentPath: string) => {
      setDeleteTarget(null);
      setContextMenu(null);
      setCollapsed((prev) => {
        if (!parentPath || !prev.has(parentPath)) return prev;
        const next = new Set(prev);
        next.delete(parentPath);
        return next;
      });
      setInline({ mode: kind, parentPath, targetPath: null, value: "", error: null });
    },
    [],
  );

  const startRename = useCallback((node: FileNode) => {
    setDeleteTarget(null);
    setContextMenu(null);
    setInline({
      mode: "rename",
      parentPath: parentPathOf(node.path),
      targetPath: node.path,
      value: node.name,
      error: null,
    });
  }, []);

  // Focus + select the text when an inline editor opens. Runs once
  // per editor (see inlineFocusKeyRef): keystrokes must not re-run
  // it, or the selection would swallow the character just typed.
  //
  // Rename selects the FULL name, not just the stem. VS Code selects
  // the stem, but with a stem selection the original extension stays
  // in the box while the user types, so typing the full name
  // "smoke-renamed.txt" produces the input value
  // "smoke-renamed.txt.txt" — and no commit-time rule can tell that
  // apart from a name the user genuinely typed with two extensions.
  // With the full name selected, the first keystroke replaces the
  // whole name, so the input value is exactly what the user typed:
  // a full name comes out exact, and a stem-only name gets the
  // original extension back from normalizeRenameName() at commit.
  useEffect(() => {
    if (!inline) {
      inlineFocusKeyRef.current = null;
      return;
    }
    const key = `${inline.mode}:${inline.targetPath ?? ""}:${inline.parentPath}`;
    if (inlineFocusKeyRef.current === key) return;
    inlineFocusKeyRef.current = key;
    inlineCommittedRef.current = false;
    if (!inlineInputRef.current) return;
    const input = inlineInputRef.current;
    input.focus();
    if (inline.mode === "rename") {
      input.setSelectionRange(0, inline.value.length);
    }
  }, [inline]);

  // Close transient UI on outside click / Escape.
  useEffect(() => {
    if (!contextMenu && !deleteTarget) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setContextMenu(null);
        setDeleteTarget(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [contextMenu, deleteTarget]);

  const confirmInline = useCallback(() => {
    if (!inline || inlineCommittedRef.current) return;
    // Renaming a file: normalise the typed name first (see
    // normalizeRenameName) so typing the full name with its extension
    // does not double it, and a stem-only name keeps the extension.
    // Validation and the duplicate check run on the final name.
    const targetNode =
      inline.mode === "rename" && inline.targetPath
        ? findNodeByPath(files, inline.targetPath)
        : null;
    const name =
      targetNode?.type === "file"
        ? normalizeRenameName(inline.value, targetNode.name)
        : inline.value.trim();
    const siblings = getSiblingNames(files, inline.parentPath).filter(
      (s) =>
        !(inline.mode === "rename" && inline.targetPath?.endsWith(`/${s}`)) &&
        !(inline.mode === "rename" && inline.targetPath === s),
    );
    const error = validateFileName(name, siblings);
    if (error) {
      setInline((prev) => (prev ? { ...prev, error } : prev));
      return;
    }
    inlineCommittedRef.current = true;
    if (inline.mode === "create-file") {
      onCreateFile?.(inline.parentPath, name);
      onSelectFile(joinPath(inline.parentPath, name));
    } else if (inline.mode === "create-folder") {
      onCreateFolder?.(inline.parentPath, name);
    } else if (inline.targetPath) {
      const newPath = joinPath(inline.parentPath, name);
      if (newPath !== inline.targetPath) {
        onRename?.(inline.targetPath, newPath);
        if (selectedPath === inline.targetPath) onSelectFile(newPath);
      }
    }
    setInline(null);
  }, [inline, files, onCreateFile, onCreateFolder, onRename, onSelectFile, selectedPath]);

  const cancelInline = useCallback(() => setInline(null), []);

  const handleInlineKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmInline();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelInline();
      }
      e.stopPropagation();
    },
    [confirmInline, cancelInline],
  );

  const handleInlineBlur = useCallback(() => {
    // Confirm on blur only if there is a value; an empty blur just cancels.
    if (inline?.value.trim()) confirmInline();
    else cancelInline();
  }, [inline, confirmInline, cancelInline]);

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    onDelete?.(deleteTarget.path, deleteTarget.isFolder);
    setDeleteTarget(null);
  }, [deleteTarget, onDelete]);

  const openContextMenu = useCallback((e: React.MouseEvent, path: string, isFolder: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 190);
    const y = Math.min(e.clientY, window.innerHeight - 220);
    setContextMenu({ x, y, path, isFolder });
  }, []);

  const renderInlineInput = (depth: number) => {
    if (!inline) return null;
    const placeholder =
      inline.mode === "create-file"
        ? "file name (e.g. utils.ts)"
        : inline.mode === "create-folder"
          ? "folder name"
          : "new name";
    return (
      <div style={{ paddingLeft: `${depth * 12 + 24}px` }} className="pr-2 py-0.5">
        <input
          ref={inlineInputRef}
          value={inline.value}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setInline((prev) => (prev ? { ...prev, value: e.target.value, error: null } : prev))}
          onKeyDown={handleInlineKeyDown}
          onBlur={handleInlineBlur}
          className="w-full rounded-sm border px-1.5 py-1 text-xs outline-none"
          style={{
            backgroundColor: "#3c3c3c",
            borderColor: VSCODE_ACCENT,
            color: VSCODE_TEXT,
          }}
        />
        {inline.error && (
          <p role="alert" className="mt-1 text-[11px] leading-tight text-red-400">
            {inline.error}
          </p>
        )}
      </div>
    );
  };

  const renderTree = (nodes: FileNode[], depth: number): React.ReactNode => {
    return sortNodes(nodes).map((node) => {
      const isFolder = node.type === "folder";
      const isOpen = isFolder && !collapsed.has(node.path);
      const isSelected = !isFolder && selectedPath === node.path;
      const isAiEditing = !isFolder && aiEditingPath === node.path;
      const isDirty = !isFolder && dirtySet.has(node.path);
      const isRenaming = inline?.mode === "rename" && inline.targetPath === node.path;

      if (isRenaming) {
        return (
          <div key={node.id}>
            {renderInlineInput(depth)}
          </div>
        );
      }

      return (
        <div key={node.id}>
          <button
            type="button"
            onClick={() => {
              if (isFolder) toggleFolder(node.path);
              else onSelectFile(node.path);
            }}
            onDoubleClick={() => {
              if (!isFolder) openFile(node.path);
            }}
            onContextMenu={(e) => openContextMenu(e, node.path, isFolder)}
            onKeyDown={(e) => {
              if (e.key === "F2" && onRename) {
                e.preventDefault();
                startRename(node);
              } else if (e.key === "Delete" && onDelete) {
                e.preventDefault();
                setDeleteTarget({ path: node.path, name: node.name, isFolder });
              }
            }}
            title={
              isFolder
                ? node.path
                : `${node.path}${isAiEditing ? " — AI is currently editing this file" : ""}${isDirty ? " — unsaved changes" : ""}`
            }
            aria-label={isFolder ? `Folder ${node.name}` : `File ${node.name}`}
            aria-expanded={isFolder ? isOpen : undefined}
            style={{ paddingLeft: `${depth * 12 + 10}px` }}
            className={`w-full flex items-center gap-1.5 py-1.5 pr-2 text-xs transition text-left cursor-pointer ${
              isSelected
                ? "text-white border-r-2"
                : "hover:bg-white/5"
            }`}
          >
            {isFolder ? (
              <>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: VSCODE_SECONDARY }} />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: VSCODE_SECONDARY }} />
                )}
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#dcb67a]" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-[#dcb67a]" />
                )}
                <span className="truncate font-medium" style={{ color: VSCODE_TEXT }}>
                  {node.name}
                </span>
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" aria-hidden="true" />
                {getFileIcon(node.name)}
                <span
                  className="truncate"
                  style={{ color: isSelected ? "#ffffff" : VSCODE_TEXT }}
                >
                  {node.name}
                </span>
                <span className="ml-auto flex items-center gap-1.5 shrink-0">
                  {isDirty && (
                    <span
                      title="Unsaved changes"
                      aria-label="Unsaved changes"
                      className="h-2 w-2 rounded-full bg-white"
                    />
                  )}
                  {isAiEditing && (
                    <span
                      title="AI is currently editing this file"
                      aria-label="AI is currently editing this file"
                      className="h-2 w-2 rounded-full bg-cyan-400 animate-ping"
                    />
                  )}
                </span>
              </>
            )}
          </button>
          {isFolder && isOpen && node.children && (
            <div>
              {inline &&
                (inline.mode === "create-file" || inline.mode === "create-folder") &&
                inline.parentPath === node.path &&
                renderInlineInput(depth + 1)}
              {renderTree(node.children, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const menuTarget = contextMenu
    ? contextMenu.path
      ? findNodeByPath(files, contextMenu.path)
      : null
    : null;
  const menuIsFolder = contextMenu?.isFolder ?? false;
  const menuParentPath = contextMenu
    ? menuIsFolder
      ? contextMenu.path
      : parentPathOf(contextMenu.path)
    : "";

  return (
    <aside
      className="h-full flex flex-col border-r select-none"
      style={{ backgroundColor: VSCODE_BG, borderColor: VSCODE_BORDER }}
    >
      <div
        className="px-3 py-2.5 border-b flex items-center justify-between"
        style={{ borderColor: VSCODE_BORDER }}
      >
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: VSCODE_SECONDARY }}
        >
          Explorer
        </span>
        <span className="flex items-center gap-0.5">
          <button
            type="button"
            title={onCreateFile ? "New File" : "New File (not wired up yet)"}
            aria-label="New File"
            disabled={!onCreateFile}
            onClick={() => startCreate("create-file", "")}
            className="rounded p-1 transition hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            style={{ color: VSCODE_TEXT }}
          >
            <FilePlus2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={onCreateFolder ? "New Folder" : "New Folder (not wired up yet)"}
            aria-label="New Folder"
            disabled={!onCreateFolder}
            onClick={() => startCreate("create-folder", "")}
            className="rounded p-1 transition hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            style={{ color: VSCODE_TEXT }}
          >
            <FolderPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Collapse All Folders"
            aria-label="Collapse All Folders"
            onClick={collapseAll}
            className="rounded p-1 transition hover:bg-white/10 cursor-pointer"
            style={{ color: VSCODE_TEXT }}
          >
            <ChevronsDownUp className="h-4 w-4" />
          </button>
        </span>
      </div>

      {deleteTarget && (
        <div
          role="alertdialog"
          aria-label={`Delete ${deleteTarget.isFolder ? "folder" : "file"}`}
          className="mx-2 mt-2 rounded border p-2.5 text-xs"
          style={{ backgroundColor: "#3c3c3c", borderColor: VSCODE_BORDER, color: VSCODE_TEXT }}
        >
          <p className="font-medium">
            Delete {deleteTarget.isFolder ? "folder" : "file"} “{deleteTarget.name}”?
          </p>
          <p className="mt-1 break-all" style={{ color: VSCODE_SECONDARY }}>
            {deleteTarget.path}
            {deleteTarget.isFolder ? " and everything inside it" : ""}
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={confirmDelete}
              className="rounded px-2.5 py-1 font-medium text-white cursor-pointer"
              style={{ backgroundColor: "#c72e2e" }}
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded px-2.5 py-1 cursor-pointer"
              style={{ backgroundColor: "#555555", color: VSCODE_TEXT }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div
        className="flex-1 overflow-y-auto py-1.5"
        onContextMenu={(e) => {
          // Empty-area right-click: root-level menu.
          if ((e.target as HTMLElement).closest("button")) return;
          openContextMenu(e, "", true);
        }}
      >
        {inline &&
          (inline.mode === "create-file" || inline.mode === "create-folder") &&
          inline.parentPath === "" &&
          renderInlineInput(0)}
        {files.length === 0 ? (
          <p className="px-3 py-2 text-xs" style={{ color: VSCODE_SECONDARY }}>
            No files yet. Right-click or use the + buttons above to create one.
          </p>
        ) : (
          renderTree(files, 0)
        )}
      </div>

      {contextMenu && (
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-50 w-44 rounded-md border py-1 shadow-lg"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
            backgroundColor: VSCODE_BG,
            borderColor: VSCODE_BORDER,
            color: VSCODE_TEXT,
          }}
        >
          {menuIsFolder && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!onCreateFile}
                onClick={() => startCreate("create-file", menuParentPath)}
                className="w-full px-3 py-1.5 text-left text-xs hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                New File
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!onCreateFolder}
                onClick={() => startCreate("create-folder", menuParentPath)}
                className="w-full px-3 py-1.5 text-left text-xs hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                New Folder
              </button>
              <div className="my-1 border-t" style={{ borderColor: VSCODE_BORDER }} />
            </>
          )}
          {menuTarget && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!onRename}
                onClick={() => startRename(menuTarget)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" /> Rename
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!onDelete}
                onClick={() => {
                  setContextMenu(null);
                  setDeleteTarget({
                    path: menuTarget.path,
                    name: menuTarget.name,
                    isFolder: menuTarget.type === "folder",
                  });
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-400 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </>
          )}
          {!menuTarget && !menuIsFolder && (
            <p className="px-3 py-1.5 text-xs" style={{ color: VSCODE_SECONDARY }}>
              No actions here
            </p>
          )}
          {contextMenu.path === "" && (
            <button
              type="button"
              role="menuitem"
              onClick={() => setContextMenu(null)}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-white/10 cursor-pointer"
              style={{ color: VSCODE_SECONDARY }}
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
