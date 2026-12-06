"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Menu action ids — every menu item dispatches one of these via the
 * single `onAction` callback. The integrator (page.tsx, Agent 5) wires
 * each id to the real handler; any id it has not wired MUST be passed
 * in `disabledActions` so the item renders visibly disabled instead
 * of looking clickable and doing nothing.
 *
 * No menu item fetches, navigates, or mutates app state itself.
 */
export type MenuActionId =
  // File
  | "file.new-file"
  | "file.new-folder"
  | "file.open-file"
  | "file.save"
  | "file.save-all"
  | "file.close-tab"
  // Edit
  | "edit.undo"
  | "edit.redo"
  | "edit.find"
  | "edit.replace"
  | "edit.select-all"
  // Selection
  | "selection.select-line"
  | "selection.expand-selection"
  | "selection.shrink-selection"
  | "selection.add-cursor-below"
  | "selection.add-cursor-above"
  // View
  | "view.explorer"
  | "view.search"
  | "view.terminal"
  | "view.problems"
  | "view.toggle-sidebar"
  | "view.toggle-fullscreen"
  | "view.appearance"
  // Go
  | "go.go-to-line"
  | "go.quick-open"
  | "go.switch-editor"
  // Run
  | "run.run-tests"
  | "run.build-project"
  | "run.type-check"
  // Terminal
  | "terminal.new-terminal"
  | "terminal.toggle-terminal"
  | "terminal.clear-terminal"
  // Help
  | "help.keyboard-shortcuts"
  | "help.documentation"
  | "help.about";

interface MenuItemDef {
  id: MenuActionId;
  label: string;
  /** Shown on the right of the item, e.g. "Ctrl+S". */
  hint?: string;
  /** Visual separator above this item. */
  separator?: boolean;
}

interface MenuDef {
  label: string;
  items: MenuItemDef[];
}

const MENUS: MenuDef[] = [
  {
    label: "File",
    items: [
      { id: "file.new-file", label: "New File", hint: "Ctrl+N" },
      { id: "file.new-folder", label: "New Folder" },
      { id: "file.open-file", label: "Open File…", hint: "Ctrl+O" },
      { id: "file.save", label: "Save", hint: "Ctrl+S", separator: true },
      { id: "file.save-all", label: "Save All", hint: "Ctrl+Shift+S" },
      { id: "file.close-tab", label: "Close Tab", hint: "Ctrl+W", separator: true },
    ],
  },
  {
    label: "Edit",
    items: [
      { id: "edit.undo", label: "Undo", hint: "Ctrl+Z" },
      { id: "edit.redo", label: "Redo", hint: "Ctrl+Y" },
      { id: "edit.find", label: "Find", hint: "Ctrl+F", separator: true },
      { id: "edit.replace", label: "Replace", hint: "Ctrl+H" },
      { id: "edit.select-all", label: "Select All", hint: "Ctrl+A", separator: true },
    ],
  },
  {
    label: "Selection",
    items: [
      { id: "selection.select-line", label: "Select Line", hint: "Ctrl+L" },
      { id: "selection.expand-selection", label: "Expand Selection", hint: "Shift+Alt+→" },
      { id: "selection.shrink-selection", label: "Shrink Selection", hint: "Shift+Alt+←" },
      { id: "selection.add-cursor-below", label: "Add Cursor Below", hint: "Ctrl+Alt+↓", separator: true },
      { id: "selection.add-cursor-above", label: "Add Cursor Above", hint: "Ctrl+Alt+↑" },
    ],
  },
  {
    label: "View",
    items: [
      { id: "view.explorer", label: "Explorer", hint: "Ctrl+Shift+E" },
      { id: "view.search", label: "Search", hint: "Ctrl+Shift+F" },
      { id: "view.terminal", label: "Terminal", hint: "Ctrl+`" },
      { id: "view.problems", label: "Problems", hint: "Ctrl+Shift+M", separator: true },
      { id: "view.toggle-sidebar", label: "Toggle Sidebar", hint: "Ctrl+B" },
      { id: "view.toggle-fullscreen", label: "Toggle Full Screen", hint: "F11" },
      { id: "view.appearance", label: "Appearance", separator: true },
    ],
  },
  {
    label: "Go",
    items: [
      { id: "go.go-to-line", label: "Go to Line…", hint: "Ctrl+G" },
      { id: "go.quick-open", label: "Quick Open…", hint: "Ctrl+P" },
      { id: "go.switch-editor", label: "Switch Editor", hint: "Ctrl+Tab" },
    ],
  },
  {
    label: "Run",
    items: [
      { id: "run.run-tests", label: "Run Tests", hint: "npm test" },
      { id: "run.build-project", label: "Build Project", hint: "npm run build" },
      { id: "run.type-check", label: "Type Check", hint: "npx tsc --noEmit" },
    ],
  },
  {
    label: "Terminal",
    items: [
      { id: "terminal.new-terminal", label: "New Terminal" },
      { id: "terminal.toggle-terminal", label: "Toggle Terminal", hint: "Ctrl+`" },
      { id: "terminal.clear-terminal", label: "Clear Terminal" },
    ],
  },
  {
    label: "Help",
    items: [
      { id: "help.keyboard-shortcuts", label: "Keyboard Shortcuts", hint: "?" },
      { id: "help.documentation", label: "Documentation" },
      { id: "help.about", label: "About CodeBona AI" },
    ],
  },
];

export interface MenuBarProps {
  /** Single dispatch for every menu item. */
  onAction: (actionId: MenuActionId) => void;
  /**
   * Actions the integrator has NOT wired yet. Those items render
   * visibly disabled (greyed, not clickable, `aria-disabled`) —
   * never as fake live items. In particular, pass the Run actions
   * here until they are wired to a real runner, and any File/Edit
   * action with no handler yet.
   */
  disabledActions?: MenuActionId[];
}

/**
 * VS Code-style menu bar (File / Edit / Selection / View / Go / Run /
 * Terminal / Help). Controlled only through `onAction` +
 * `disabledActions`; it owns no app state and calls no API.
 *
 * Behaviour: click a top-level menu to open it; hovering another
 * top-level menu while one is open switches to it; Escape, clicking
 * outside, or choosing an item closes the menu. Arrow keys move
 * within an open menu, Enter activates, Escape closes.
 *
 * Normal-workspace UI only: the integrator must render it inside
 * the `{!codeOnlyActive && …}` gate in page.tsx, so it never
 * appears on the code-only screen. It renders no typing indicators.
 */
export function MenuBar({ onAction, disabledActions = [] }: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const [activeItem, setActiveItem] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const disabled = new Set(disabledActions);

  // Close on click outside / Escape anywhere.
  useEffect(() => {
    if (openMenu === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpenMenu(null);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  const choose = (id: MenuActionId) => {
    if (disabled.has(id)) return;
    setOpenMenu(null);
    onAction(id);
  };

  return (
    <div
      ref={rootRef}
      role="menubar"
      aria-label="Application menu"
      className="ide-menubar flex items-stretch gap-0.5 border-b border-[var(--ide-border)] bg-[var(--ide-activity-bg)] px-2 text-[13px] text-[var(--ide-text)] select-none"
    >
      {MENUS.map((menu, menuIdx) => {
        const isOpen = openMenu === menuIdx;
        return (
          <div key={menu.label} className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onClick={() => {
                setActiveItem(0);
                setOpenMenu(isOpen ? null : menuIdx);
              }}
              onMouseEnter={() => {
                // Hover switches menus only while one is already open.
                if (openMenu !== null && openMenu !== menuIdx) {
                  setActiveItem(0);
                  setOpenMenu(menuIdx);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveItem(0);
                  setOpenMenu(menuIdx);
                }
              }}
              className={`rounded px-2.5 py-1 transition cursor-pointer ${
                isOpen
                  ? "bg-[var(--ide-hover-bg)] text-white"
                  : "hover:bg-[var(--ide-hover-bg)] hover:text-white"
              }`}
            >
              {menu.label}
            </button>
            {isOpen && (
              <div
                role="menu"
                aria-label={menu.label}
                className="absolute left-0 top-full z-50 mt-1 min-w-56 rounded-lg border border-[var(--ide-border)] bg-[var(--ide-sidebar-bg)] py-1 shadow-2xl"
              >
                {menu.items.map((item, itemIdx) => {
                  const isDisabled = disabled.has(item.id);
                  const isActive = itemIdx === activeItem;
                  return (
                    <div key={item.id}>
                      {item.separator && (
                        <div className="mx-2 my-1 border-t border-[var(--ide-border)]" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        aria-disabled={isDisabled}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveItem(itemIdx)}
                        onClick={() => choose(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowDown") {
                            e.preventDefault();
                            setActiveItem((i) => Math.min(menu.items.length - 1, i + 1));
                          } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            setActiveItem((i) => Math.max(0, i - 1));
                          } else if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            choose(item.id);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setOpenMenu(null);
                          }
                        }}
                        className={`ide-menu-item flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left text-[13px] transition ${
                          isDisabled
                            ? "cursor-not-allowed text-[var(--ide-text-secondary)] opacity-50"
                            : isActive
                              ? "bg-[var(--ide-accent)] text-white cursor-pointer"
                              : "text-[var(--ide-text)] hover:bg-[var(--ide-hover-bg)] cursor-pointer"
                        }`}
                      >
                        <span>{item.label}</span>
                        {item.hint && (
                          <kbd className="shrink-0 rounded border border-[var(--ide-border)] bg-black/20 px-1.5 py-0.5 font-mono text-[10px] text-[var(--ide-text-secondary)]">
                            {item.hint}
                          </kbd>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
