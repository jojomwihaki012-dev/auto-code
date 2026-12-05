/**
 * Bridge to the Tauri desktop shell — web side.
 *
 * This module is safe to import in the browser: every function checks
 * first whether the page is actually running inside the Tauri
 * webview, and does nothing (returning null / false) when it is not.
 * The `@tauri-apps/api` package is only dynamically imported inside
 * Tauri, so the web bundle never depends on it at load time.
 *
 * What the desktop shell adds over the browser:
 * - OS-level typing via the Rust `enigo` commands (`desktop_type_text`
 *   etc.). Enigo input is OS-level but still synthetic — it is not a
 *   trusted HID device, and it types into whatever window is focused,
 *   so the user must focus the target app first. macOS needs an
 *   Accessibility grant; see desktop/README.md.
 * - Tray / menu actions (Start / Pause / Stop coding, always-on-top)
 *   delivered to this page as `desktop-action` events.
 * - The local Next.js server runs as a sidecar with CODEBONA_DATA_DIR
 *   set to the Tauri app-data directory, so desktop accounts and
 *   workspaces live outside the git repo checkout.
 */

export type DesktopAction =
  | "start-coding"
  | "pause-coding"
  | "resume-coding"
  | "stop-coding"
  | "toggle-always-on-top"
  | "show-window";

export function isTauriApp(): boolean {
  if (typeof window === "undefined") return false;
  return "__TAURI_INTERNALS__" in window;
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  return tauriInvoke<T>(command, args);
}

/** Fire-and-forget Tauri invoke: logs and swallows failures so a
 *  missing desktop command can never break typing in the browser. */
export function invokeTauri(command: string, args?: Record<string, unknown>): void {
  if (!isTauriApp()) return;
  invoke(command, args).catch((err) => {
    console.warn(`[tauri] ${command} failed:`, err);
  });
}

/** Type text into the currently focused OS window (desktop only).
 *  No-op in the browser. The caller paces the typing; this just
 *  forwards each keystroke to the Rust enigo command. */
export function tauriTypeText(text: string): void {
  invokeTauri("desktop_type_text", { text });
}

export function tauriPressKey(key: string): void {
  invokeTauri("desktop_press_key", { key });
}

export function tauriPressShortcut(shortcut: "save" | "undo" | "find"): void {
  invokeTauri("desktop_press_shortcut", { shortcut });
}

export function tauriSetAlwaysOnTop(enabled: boolean): void {
  invokeTauri("desktop_set_always_on_top", { enabled });
}

export async function tauriGetServerStatus(): Promise<{
  running: boolean;
  port: number | null;
  url: string | null;
} | null> {
  if (!isTauriApp()) return null;
  try {
    return await invoke<{
      running: boolean;
      port: number | null;
      url: string | null;
    }>("desktop_server_status");
  } catch {
    return null;
  }
}

/** Listen for tray / menu actions from the desktop shell. Returns an
 *  unlisten function. No-op (returns a no-op unlisten) in the browser. */export function onDesktopAction(
  handler: (action: DesktopAction) => void
): () => void {
  if (!isTauriApp()) return () => {};
  let unlisten: (() => void) | null = null;
  let cancelled = false;
  import("@tauri-apps/api/event")
    .then(({ listen }) =>
      listen<{ action: DesktopAction }>("desktop-action", (event) => {
        handler(event.payload.action);
      })
    )
    .then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    })
    .catch((err) => {
      console.warn("[tauri] could not listen for desktop actions:", err);
    });
  return () => {
    cancelled = true;
    unlisten?.();
  };
}

/* ------------------------------------------------------------------ */
/* Auto-update (Tauri updater plugin, desktop only)                    */
/*                                                                     */
/* The Rust side registers the updater plugin and tauri.conf.json      */
/* points it at the GitHub Releases feed                               */
/* (…/releases/latest/download/latest.json) with the public key        */
/* generated for this app. Until a release is published with a         */
/* signed latest.json, `check()` finds nothing — that is the           */
/* expected state, not an error. The private key is NOT in the         */
/* repo: it lives outside the checkout (see desktop/DISTRIBUTION.md)   */
/* and is only used by CI, from the TAURI_SIGNING_PRIVATE_KEY          */
/* secret, to sign the update artefacts.                               */
/* ------------------------------------------------------------------ */

export interface AppUpdateInfo {
  version: string;
  date: string | null;
  body: string | null;
}

/** Check the GitHub Releases feed for a newer signed version.
 *  Desktop only — returns null in the browser, when no update is
 *  available, when no release feed exists yet, or on any error. */
export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
  if (!isTauriApp()) return null;
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return null;
    return {
      version: update.version,
      date: update.date ?? null,
      body: update.body ?? null,
    };
  } catch (err) {
    console.warn("[tauri] update check failed:", err);
    return null;
  }
}

/** Download and install the update found by checkForAppUpdate, then
 *  relaunch the app. Desktop only. Returns false in the browser or
 *  when there is nothing to install. */
export async function installAppUpdate(): Promise<boolean> {
  if (!isTauriApp()) return false;
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return false;
    await update.downloadAndInstall();
    return true;
  } catch (err) {
    console.warn("[tauri] update install failed:", err);
    return false;
  }
}
