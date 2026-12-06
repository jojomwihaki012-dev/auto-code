"use client";

import { useMemo, useState } from "react";
import {
  Blocks,
  Braces,
  Check,
  HardDrive,
  Keyboard,
  Link2,
  Monitor,
  Plug,
  Search,
} from "lucide-react";

/**
 * ExtensionsPanel — a catalogue of what this app genuinely has.
 * HONESTY RULE (spec §11.7): there is no extension host, no
 * marketplace, and no install path for third-party extensions.
 * Only real items are listed: the language features Monaco already
 * provides, the VS Code bridge integration, the Tauri desktop app,
 * and the built-in capabilities the app genuinely has (human typing,
 * local folder sync, command palette / shortcuts).
 *
 * Install/enable buttons appear ONLY where a real action exists,
 * via the `onAction(id, item)` callback (or the specific
 * `onToggleBridge` / `onOpenShortcuts` callbacks). Everything else
 * shows a "Built in" badge and no button — never a fake install.
 *
 * Normal-workspace UI only: render inside the `{!codeOnlyActive}`
 * gate. No typing indicators.
 *
 * Theme: sidebar bg #252526, borders #3c3c3c, text #cccccc,
 * secondary #858585, accent #007acc, success #4ec9b0.
 */

export type VscodeBridgeStatus = "connected" | "disconnected" | "unknown";

export type ExtensionKind = "language" | "integration" | "desktop" | "feature";

export interface ExtensionItem {
  id: string;
  name: string;
  description: string;
  kind: ExtensionKind;
  /**
   * Short status shown on the item, e.g. "Built in", "Connected",
   * "Not connected". Never a claim the app cannot back up.
   */
  statusLabel: string;
  /**
   * Label for the action button. Omit (or leave undefined) when no
   * real action exists — the item then shows "Built in" with no
   * button. The button only renders when this is set AND the
   * integrator supplied `onAction` (or the matching specific
   * callback for that item).
   */
  actionLabel?: string;
  /** Extra honest detail shown under the description, if any. */
  detail?: string;
}

export const EXTENSION_KIND_LABELS: Record<ExtensionKind, string> = {
  language: "Languages",
  integration: "Integrations",
  desktop: "Desktop",
  feature: "Built-in features",
};

/** Monaco language ids the app's editor already supports (from `detectLanguage` in page.tsx). */
export const SUPPORTED_LANGUAGES: { id: string; label: string }[] = [
  { id: "typescript", label: "TypeScript" },
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "json", label: "JSON" },
  { id: "markdown", label: "Markdown" },
  { id: "yaml", label: "YAML" },
  { id: "shell", label: "Shell" },
];

export interface BuildDefaultExtensionsOptions {
  vscodeBridgeStatus?: VscodeBridgeStatus;
  isDesktop?: boolean;
  localFolderName?: string | null;
}

/**
 * The default, honest catalogue. Language items are "Built in"
 * (Monaco provides syntax highlighting / language services for
 * them). The VS Code bridge item reflects `vscodeBridgeStatus`
 * and offers a real Connect/Disconnect action when the integrator
 * wires `onAction` (id "vscode-bridge"). The Tauri item reports
 * whether the app is actually running inside the desktop shell.
 */
export function buildDefaultExtensions(
  options: BuildDefaultExtensionsOptions = {},
): ExtensionItem[] {
  const bridge = options.vscodeBridgeStatus ?? "unknown";
  const items: ExtensionItem[] = SUPPORTED_LANGUAGES.map((lang) => ({
    id: `language-${lang.id}`,
    name: lang.label,
    description: `Monaco language support for ${lang.label} files — syntax highlighting and editing in the workspace editor.`,
    kind: "language" as const,
    statusLabel: "Built in",
  }));

  items.push(
    {
      id: "vscode-bridge",
      name: "VS Code Bridge",
      description:
        "Mirrors typing one character at a time into a locally running VS Code with the CodeBona bridge extension.",
      kind: "integration",
      statusLabel:
        bridge === "connected"
          ? "Connected"
          : bridge === "disconnected"
            ? "Not connected"
            : "Status unknown",
      actionLabel: bridge === "connected" ? "Disconnect" : "Connect",
      detail:
        "One-way only: no file reads, edits back, diagnostics, or sync. " +
        "To connect: in VS Code, install the extension in vscode-extension/ and run " +
        "“CodeBona: Start WebSocket Bridge (Port 4545)”. The app connects to ws://127.0.0.1:4545.",
    },
    {
      id: "local-folder-sync",
      name: "Local Folder Sync",
      description:
        "Writes finished files into a folder you pick on your computer, so you can open them in VS Code.",
      kind: "integration",
      statusLabel: options.localFolderName
        ? `Connected: ${options.localFolderName}`
        : "Not connected",
      actionLabel: "Connect folder",
      detail:
        "Writes on file completion only, not per keystroke; needs Chrome/Edge (File System Access API) and is reconnected each session. Not continuous or bidirectional sync.",
    },
    {
      id: "tauri-desktop",
      name: "CodeBona Desktop (Tauri)",
      description:
        "Desktop shell with a local sidecar server, system tray, and OS-level keyboard typing via enigo.",
      kind: "desktop",
      statusLabel: options.isDesktop
        ? "Running in desktop app"
        : "Available as a desktop build",
      detail: options.isDesktop
        ? "Desktop typing is synthetic OS-level input (isTrusted: false) — not a trusted HID device."
        : "You are running the web app. The desktop build is Linux-only and unsigned in this release.",
    },
    {
      id: "human-mode",
      name: "Human Mode typing",
      description:
        "Types code key by key at human speeds, with variable delays, pauses, and typo-then-correct behaviour.",
      kind: "feature",
      statusLabel: "Built in",
      detail:
        "On by default. Typing indicators are hidden by default (invisible typing); the toggle lives in the editor header.",
    },
    {
      id: "shortcuts",
      name: "Command Palette & Shortcuts",
      description:
        "Ctrl/Cmd+K command palette, Ctrl/Cmd+P Quick Open, Ctrl+Shift+F global search, and the “?” cheat sheet.",
      kind: "feature",
      statusLabel: "Built in",
      actionLabel: "View shortcuts",
    },
  );
  return items;
}

/** The default catalogue with unknown bridge status / web (non-desktop) context. */
export const DEFAULT_EXTENSIONS: ExtensionItem[] = buildDefaultExtensions();

export interface ExtensionsPanelProps {
  /**
   * Full catalogue. Omit to use `buildDefaultExtensions()` with the
   * `vscodeBridgeStatus` / `isDesktop` props below.
   */
  extensions?: ExtensionItem[];
  /** VS Code bridge connection state; drives the bridge item's status. */
  vscodeBridgeStatus?: VscodeBridgeStatus;
  /** True when running inside the Tauri desktop app. */
  isDesktop?: boolean;
  /** Name of the connected local folder, if any (drives that item's status). */
  localFolderName?: string | null;
  /**
   * Real action for an item (id, item). Called only for items with
   * an `actionLabel`. Known ids: "vscode-bridge" (connect/disconnect),
   * "local-folder-sync" (pick a folder), "shortcuts" (open the cheat
   * sheet). Language / "Built in" items have no action.
   */
  onAction?: (id: string, item: ExtensionItem) => void;
  /** Specific real action for the VS Code bridge item (preferred over `onAction` for it). */
  onToggleBridge?: () => void;
  /** Specific real action for the shortcuts item (preferred over `onAction` for it). */
  onOpenShortcuts?: () => void;
  /** Specific real action for the local-folder item (preferred over `onAction` for it). */
  onConnectLocalFolder?: () => void;
}

function kindIcon(kind: ExtensionKind) {
  if (kind === "language")
    return <Braces className="h-3.5 w-3.5 shrink-0 text-[#4ec9b0]" />;
  if (kind === "desktop")
    return <Monitor className="h-3.5 w-3.5 shrink-0 text-[#007acc]" />;
  if (kind === "integration")
    return <Plug className="h-3.5 w-3.5 shrink-0 text-[#007acc]" />;
  return <Keyboard className="h-3.5 w-3.5 shrink-0 text-[#858585]" />;
}

export function ExtensionsPanel({
  extensions,
  vscodeBridgeStatus,
  isDesktop,
  localFolderName,
  onAction,
  onToggleBridge,
  onOpenShortcuts,
  onConnectLocalFolder,
}: ExtensionsPanelProps) {
  const [query, setQuery] = useState("");

  const items = useMemo(
    () =>
      extensions ??
      buildDefaultExtensions({ vscodeBridgeStatus, isDesktop, localFolderName }),
    [extensions, vscodeBridgeStatus, isDesktop, localFolderName],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    );
  }, [items, query]);

  const groups = useMemo(() => {
    const order: ExtensionKind[] = ["language", "integration", "desktop", "feature"];
    return order
      .map((kind) => ({
        kind,
        items: filtered.filter((item) => item.kind === kind),
      }))
      .filter((group) => group.items.length > 0);
  }, [filtered]);

  const handleAction = (item: ExtensionItem) => {
    if (item.id === "vscode-bridge" && onToggleBridge) {
      onToggleBridge();
      return;
    }
    if (item.id === "shortcuts" && onOpenShortcuts) {
      onOpenShortcuts();
      return;
    }
    if (item.id === "local-folder-sync" && onConnectLocalFolder) {
      onConnectLocalFolder();
      return;
    }
    onAction?.(item.id, item);
  };

  const actionAvailable = (item: ExtensionItem): boolean => {
    if (!item.actionLabel) return false;
    if (item.id === "vscode-bridge") return Boolean(onToggleBridge || onAction);
    if (item.id === "shortcuts") return Boolean(onOpenShortcuts || onAction);
    if (item.id === "local-folder-sync")
      return Boolean(onConnectLocalFolder || onAction);
    return Boolean(onAction);
  };

  return (
    <aside className="flex h-full w-full flex-col bg-[#252526] text-[#cccccc] select-none">
      <div className="border-b border-[#3c3c3c] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider">
          Extensions
        </span>
      </div>

      <div className="border-b border-[#3c3c3c] px-3 py-2.5">
        <div className="flex items-center gap-2 rounded border border-[#3c3c3c] bg-[#3c3c3c]/40 px-2 py-1.5 focus-within:border-[#007acc]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search extensions…"
            aria-label="Search extensions"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#cccccc] placeholder:text-[#858585] outline-none"
          />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-[#858585]">
          Only built-in capabilities are listed. There is no marketplace
          and no third-party extension install in this app.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
        {filtered.length === 0 && (
          <p className="px-3 py-3 text-xs text-[#858585]">
            No extensions match “{query}”.
          </p>
        )}
        {groups.map((group) => (
          <div key={group.kind}>
            <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#858585]">
              {EXTENSION_KIND_LABELS[group.kind]}
            </p>
            <div className="py-1">
              {group.items.map((item) => {
                const canAct = actionAvailable(item);
                return (
                  <div
                    key={item.id}
                    className="border-b border-[#3c3c3c]/50 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      {kindIcon(item.kind)}
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">
                        {item.name}
                      </span>
                      {item.statusLabel === "Connected" ||
                      item.statusLabel === "Running in desktop app" ||
                      item.statusLabel.startsWith("Connected:") ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#4ec9b0]/15 px-1.5 py-0.5 text-[10px] text-[#4ec9b0]">
                          <Check className="h-3 w-3" />
                          {item.statusLabel}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#3c3c3c] px-1.5 py-0.5 text-[10px] text-[#cccccc]">
                          {item.statusLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#858585]">
                      {item.description}
                    </p>
                    {item.detail && (
                      <p className="mt-1 text-[11px] leading-snug text-[#858585]">
                        {item.detail}
                      </p>
                    )}
                    {item.actionLabel && canAct && (
                      <button
                        type="button"
                        onClick={() => handleAction(item)}
                        className="mt-2 rounded border border-[#3c3c3c] px-2 py-1 text-[11px] text-[#cccccc] hover:border-[#007acc] cursor-pointer"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                    {item.actionLabel && !canAct && (
                      <p
                        className="mt-2 flex items-center gap-1 text-[11px] text-[#858585]"
                        title="This action is not wired yet — the integrator must pass onAction or the matching callback"
                      >
                        <Link2 className="h-3 w-3 shrink-0" />
                        {item.actionLabel} — not wired yet
                      </p>
                    )}
                    {!item.actionLabel && (
                      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#858585]">
                        <HardDrive className="h-3 w-3 shrink-0" />
                        Built in — no install needed
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <p className="flex items-start gap-1.5 px-3 py-2.5 text-[11px] leading-snug text-[#858585]">
          <Blocks className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            No marketplace, no install, no third-party extensions — anything
            that cannot be done by an existing handler is shown as
            “Built in”, not as a button.
          </span>
        </p>
      </div>
    </aside>
  );
}
