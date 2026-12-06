"use client";

import type { EditorSettings } from "./CodeEditorPanel";

/**
 * SettingsPanel — editor settings UI for the Settings sidebar view.
 * Small, honest, and local: it edits EditorSettings (theme, font
 * size/family, minimap, word wrap, line numbers, tab size) and reports
 * every change to the owner, which persists via
 * loadEditorSettings/saveEditorSettings and passes the settings down
 * to CodeEditorPanel. It never touches localStorage itself.
 *
 * Normal-workspace UI only: rendered inside the {!codeOnlyActive}
 * gate in page.tsx. No typing indicators.
 */
export interface SettingsPanelProps {
  settings: EditorSettings;
  onChange: (settings: EditorSettings) => void;
}

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  const row = "flex items-center justify-between gap-3 px-3 py-2.5";
  const label = "text-xs text-[#cccccc]";
  const selectClass =
    "rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2 py-1 text-xs text-[#cccccc] cursor-pointer";
  return (
    <aside className="flex h-full w-full flex-col bg-[#252526] text-[#cccccc] select-none overflow-y-auto">
      <div className="flex items-center justify-between border-b border-[#3c3c3c] px-3 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider">
          Settings
        </span>
      </div>

      <div className={row}>
        <label htmlFor="ide-setting-theme" className={label}>
          Editor theme
        </label>
        <select
          id="ide-setting-theme"
          value={settings.theme}
          onChange={(e) =>
            onChange({
              ...settings,
              theme: e.target.value as EditorSettings["theme"],
            })
          }
          className={selectClass}
        >
          <option value="dark">Dark</option>
          <option value="light">Light</option>
          <option value="high-contrast">High Contrast</option>
        </select>
      </div>

      <div className={row}>
        <label htmlFor="ide-setting-font-size" className={label}>
          Font size
        </label>
        <input
          id="ide-setting-font-size"
          type="number"
          min={8}
          max={32}
          value={settings.fontSize}
          onChange={(e) => {
            const next = Math.min(
              32,
              Math.max(8, Math.floor(Number(e.target.value) || 13)),
            );
            onChange({ ...settings, fontSize: next });
          }}
          className="w-16 rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2 py-1 text-xs text-[#cccccc]"
        />
      </div>

      <div className={row}>
        <label htmlFor="ide-setting-font-family" className={label}>
          Font family
        </label>
        <select
          id="ide-setting-font-family"
          value={settings.fontFamily}
          onChange={(e) =>
            onChange({ ...settings, fontFamily: e.target.value })
          }
          className={selectClass}
        >
          <option value="var(--font-jetbrains-mono), ui-monospace, monospace">
            JetBrains Mono
          </option>
          <option value="ui-monospace, monospace">Monospace</option>
          <option value="system-ui, sans-serif">System</option>
        </select>
      </div>

      <div className={row}>
        <span className={label}>Minimap</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.minimap}
          onClick={() => onChange({ ...settings, minimap: !settings.minimap })}
          className={`rounded border px-2 py-1 text-xs cursor-pointer ${
            settings.minimap
              ? "border-[#007acc] bg-[#007acc]/20 text-white"
              : "border-[#3c3c3c] text-[#858585]"
          }`}
        >
          {settings.minimap ? "On" : "Off"}
        </button>
      </div>

      <div className={row}>
        <span className={label}>Word wrap</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.wordWrap === "on"}
          onClick={() =>
            onChange({
              ...settings,
              wordWrap: settings.wordWrap === "on" ? "off" : "on",
            })
          }
          className={`rounded border px-2 py-1 text-xs cursor-pointer ${
            settings.wordWrap === "on"
              ? "border-[#007acc] bg-[#007acc]/20 text-white"
              : "border-[#3c3c3c] text-[#858585]"
          }`}
        >
          {settings.wordWrap === "on" ? "On" : "Off"}
        </button>
      </div>

      <div className={row}>
        <label htmlFor="ide-setting-line-numbers" className={label}>
          Line numbers
        </label>
        <select
          id="ide-setting-line-numbers"
          value={settings.lineNumbers}
          onChange={(e) =>
            onChange({
              ...settings,
              lineNumbers: e.target.value as EditorSettings["lineNumbers"],
            })
          }
          className={selectClass}
        >
          <option value="on">On</option>
          <option value="off">Off</option>
          <option value="relative">Relative</option>
        </select>
      </div>

      <div className={row}>
        <label htmlFor="ide-setting-tab-size" className={label}>
          Tab size
        </label>
        <select
          id="ide-setting-tab-size"
          value={settings.tabSize}
          onChange={(e) =>
            onChange({ ...settings, tabSize: Number(e.target.value) || 2 })
          }
          className={selectClass}
        >
          {[1, 2, 4, 8].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <p className="px-3 py-2 text-[11px] leading-relaxed text-[#858585]">
        Editor settings only. They are saved in this browser and applied to
        the editor immediately. The theme setting affects the code editor;
        the rest of the app stays dark.
      </p>
    </aside>
  );
}
