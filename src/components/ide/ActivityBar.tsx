"use client";

import {
  Bug,
  Files,
  GitBranch,
  Blocks,
  Settings,
  User,
  Search,
} from "lucide-react";

/**
 * ActivityBar — the permanent vertical rail on the far left of the
 * normal workspace (VS Code-style). Pure view switcher: it owns no
 * panel content and no app state. The integrator (page.tsx) owns
 * `activeView` and renders the matching sidebar panel.
 *
 * Normal-workspace UI only: it must live inside the
 * `{!codeOnlyActive && ...}` gate in page.tsx, never on the
 * code-only screen. It shows no typing indicators.
 *
 * Theme: VS Code dark — bar bg #333333, text #cccccc, accent #007acc.
 */

export type ActivityView =
  | "explorer"
  | "search"
  | "source-control"
  | "run-debug"
  | "extensions"
  | "accounts"
  | "settings";

/** The four views that have a sidebar panel in Phase 1 (spec §10.2). */
export type SidebarView = "explorer" | "search" | "source-control" | "extensions";

export const SIDEBAR_VIEWS: SidebarView[] = [
  "explorer",
  "search",
  "source-control",
  "extensions",
];

export interface ActivityBarProps {
  /** Currently selected activity. Owned by the integrator. */
  activeView: ActivityView;
  /**
   * Called when an activity icon is clicked. This is the primary
   * callback (task contract). For "accounts"/"settings" it is only
   * used as a fallback when `onOpenAccounts` / `onOpenSettings`
   * are not supplied.
   */
  onSelect: (view: ActivityView) => void;
  /**
   * Alias for `onSelect`, matching the spec §10.2 contract
   * (`onSelectView`). If supplied it is called instead of `onSelect`
   * for the four sidebar views; `onSelect` still receives every click.
   * Integrators should wire one of the two, not both.
   */
  onSelectView?: (view: ActivityView) => void;
  /** Optional badge counts (a number, or null/undefined = no badge). */
  explorerBadge?: number | null;
  searchBadge?: number | null;
  sourceControlBadge?: number | null;
  runDebugBadge?: number | null;
  extensionsBadge?: number | null;
  /** Generic badge map; a per-view prop above wins over this map. */
  badges?: Partial<Record<ActivityView, number | null>>;
  /** True while a coding session is active (drives the Run & Debug title). */
  isSessionActive?: boolean;
  /** Real action for the Accounts icon (e.g. open the account menu). */
  onOpenAccounts?: () => void;
  /** Real action for the Settings icon (e.g. open settings / config). */
  onOpenSettings?: () => void;
  /**
   * Real action for Run and Debug. There is no Run & Debug panel in
   * Phase 1 (no debugger backend exists), so clicking the icon calls
   * `onSelect("run-debug")` and, when supplied, this callback — the
   * integrator must give it a real destination (for example the
   * terminal / Problems view). Do not leave it unhandled.
   */
  onOpenRunDebug?: () => void;
}

function formatBadge(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export function ActivityBar({
  activeView,
  onSelect,
  onSelectView,
  explorerBadge,
  searchBadge,
  sourceControlBadge,
  runDebugBadge,
  extensionsBadge,
  badges,
  isSessionActive,
  onOpenAccounts,
  onOpenSettings,
  onOpenRunDebug,
}: ActivityBarProps) {
  const badgeFor = (view: ActivityView, specific?: number | null): number | null => {
    if (specific !== undefined && specific !== null) return specific;
    const fromMap = badges?.[view];
    return fromMap ?? null;
  };

  const select = (view: ActivityView) => {
    if (onSelectView) onSelectView(view);
    onSelect(view);
  };

  const handleAccounts = () => {
    if (onOpenAccounts) {
      onOpenAccounts();
      return;
    }
    select("accounts");
  };

  const handleSettings = () => {
    if (onOpenSettings) {
      onOpenSettings();
      return;
    }
    select("settings");
  };

  const handleRunDebug = () => {
    if (onOpenRunDebug) onOpenRunDebug();
    select("run-debug");
  };

  const item = (
    view: ActivityView,
    label: string,
    badge: number | null,
    icon: React.ReactNode,
    onClick: () => void,
  ) => {
    const active = activeView === view;
    return (
      <button
        key={view}
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={active}
        title={label}
        className={`relative flex h-12 w-12 items-center justify-center transition cursor-pointer ${
          active ? "text-white" : "text-[#858585] hover:text-[#cccccc]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0 top-0 h-full w-[2px] ${
            active ? "bg-[#007acc]" : "bg-transparent"
          }`}
        />
        {icon}
        {badge !== null && badge > 0 && (
          <span
            aria-label={`${badge} ${label} notifications`}
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#007acc] px-1 text-[10px] font-semibold leading-none text-white"
          >
            {formatBadge(badge)}
          </span>
        )}
      </button>
    );
  };

  return (
    <nav
      aria-label="Activity Bar"
      className="flex h-full w-12 shrink-0 flex-col items-center justify-between bg-[#333333] select-none"
    >
      <div className="flex flex-col items-center">
        {item(
          "explorer",
          "Explorer",
          badgeFor("explorer", explorerBadge),
          <Files className="h-5 w-5" />,
          () => select("explorer"),
        )}
        {item(
          "search",
          "Search (Ctrl+Shift+F)",
          badgeFor("search", searchBadge),
          <Search className="h-5 w-5" />,
          () => select("search"),
        )}
        {item(
          "source-control",
          "Source Control",
          badgeFor("source-control", sourceControlBadge),
          <GitBranch className="h-5 w-5" />,
          () => select("source-control"),
        )}
        {item(
          "run-debug",
          isSessionActive
            ? "Run and Debug (session active)"
            : "Run and Debug",
          badgeFor("run-debug", runDebugBadge),
          <Bug className="h-5 w-5" />,
          handleRunDebug,
        )}
        {item(
          "extensions",
          "Extensions",
          badgeFor("extensions", extensionsBadge),
          <Blocks className="h-5 w-5" />,
          () => select("extensions"),
        )}
      </div>
      <div className="flex flex-col items-center pb-1">
        {item(
          "accounts",
          "Accounts",
          badgeFor("accounts"),
          <User className="h-5 w-5" />,
          handleAccounts,
        )}
        {item(
          "settings",
          "Settings",
          badgeFor("settings"),
          <Settings className="h-5 w-5" />,
          handleSettings,
        )}
      </div>
    </nav>
  );
}
