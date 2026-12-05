/**
 * Virtual HID keyboard emulation — the desktop path, scaffolded
 * honestly. Read this before assuming anything here types keys.
 *
 * A web page CANNOT create a trusted OS-level HID device. The
 * browser sandbox gives a page no access to the USB/HID stack, to
 * /dev/uinput, to SendInput, or to CGEvent, and that is by design:
 * if a web page could inject trusted keystrokes, any site could
 * type into any app on your computer. Synthetic DOM keyboard events
 * (see `SyntheticKeyboardDriver` in keyboardAutomation.ts) are the
 * strongest thing the web can do, and they carry `isTrusted: false`
 * and cannot leave the page.
 *
 * So this file does NOT pretend the web app is a HID device. It
 * defines the interface a real desktop helper must satisfy, ships
 * the only implementation the web can honestly offer (an unavailable
 * one that says so), and documents the design for the desktop-exe
 * follow-up, where a native helper — running outside the browser,
 * with the user's explicit permission — can do this properly.
 *
 * No native helper is bundled with the web app, and none is
 * installed by it: adding one would mean a native module or a
 * separate signed binary (see HID_DESIGN below), which is the
 * desktop exe's job, not the web app's. The desktop shell
 * (desktop/ — a Tauri app) now ships that helper: its Rust side
 * types OS-level with enigo through Tauri commands, wired in as
 * the "tauri" keyboard driver (see keyboardAutomation.ts). That is
 * still synthetic input, not a trusted HID device — enigo cannot
 * make isTrusted=true keystrokes either — and it types into
 * whatever window is focused, so the user must focus the target
 * app first. Do not add a kernel driver, do not bypass OS
 * security, and do not claim the web app is a HID device.
 */

export type HidKey =
  | "Enter"
  | "Tab"
  | "Backspace"
  | "Delete"
  | "ArrowLeft"
  | "ArrowRight"
  | "ArrowUp"
  | "ArrowDown"
  | "Escape"
  | "Space";

/**
 * The contract a native HID helper must satisfy. It runs OUTSIDE the
 * browser, as a process the user explicitly launched and permitted,
 * and it types only into the application the user explicitly
 * targeted — never system-wide, never unattended, never into a
 * password field or another person's session.
 */
export interface HidKeyboardDriver {
  /** Human-readable name, e.g. "Linux uinput helper". */
  readonly name: string;
  /** Whether this helper can actually run on this machine right now
   *  (helper installed, OS permission granted, target app focused). */
  isAvailable(): boolean;
  /** Why it is not available, in plain language, when it isn't. */
  unavailableReason(): string | null;
  /** Type text into the targeted app, key by key, at human speed. */
  typeText(text: string): Promise<void>;
  /** Press one named key in the targeted app. */
  pressKey(key: HidKey): Promise<void>;
  /** Ctrl+S / Ctrl+Z / Ctrl+F in the targeted app. */
  pressShortcut(shortcut: "save" | "undo" | "find"): Promise<void>;
}

export const HID_UNAVAILABLE_MESSAGE =
  "Virtual HID keyboard is not available in the web app: a browser page cannot create a trusted OS-level HID device. " +
  "Synthetic keyboard events (isTrusted: false, this page only) are the strongest the web can do. " +
  "Real HID typing needs the desktop app with its native helper — see the guide.";

export class HidUnavailableError extends Error {
  constructor() {
    super(HID_UNAVAILABLE_MESSAGE);
    this.name = "HidUnavailableError";
  }
}

/**
 * The only HID implementation the web app can honestly offer: it is
 * always unavailable, and it says so instead of silently pretending
 * to type. Any code that needs real HID must check `isAvailable()`
 * first and surface `unavailableReason()` to the user.
 */
export class NoOpHidKeyboardDriver implements HidKeyboardDriver {
  readonly name = "HID (unavailable in web)";

  isAvailable(): boolean {
    return false;
  }

  unavailableReason(): string | null {
    return HID_UNAVAILABLE_MESSAGE;
  }

  typeText(): Promise<void> {
    return Promise.reject(new HidUnavailableError());
  }

  pressKey(): Promise<void> {
    return Promise.reject(new HidUnavailableError());
  }

  pressShortcut(): Promise<void> {
    return Promise.reject(new HidUnavailableError());
  }
}

/** The web app's HID driver: always the unavailable one. */
export function getHidKeyboardDriver(): HidKeyboardDriver {
  return new NoOpHidKeyboardDriver();
}

/**
 * Design for the desktop-exe follow-up (NOT implemented here).
 * Each OS has exactly one honest mechanism, and each one needs the
 * user's explicit permission plus a signed native helper that the
 * user installed on purpose. Nothing here is automatic, nothing is
 * silent, and the helper must only ever type into the application
 * the user explicitly targeted.
 */
export const HID_DESIGN = {
  principle:
    "The helper runs outside the browser, is launched and permitted by the user, and types only into the app the user explicitly targeted.",
  desktop: {
    mechanism: "Tauri shell + enigo (desktop/)",
    status:
      "Implemented as the 'tauri' keyboard driver: the desktop app's Rust side calls enigo to type OS-level keystrokes into the focused window, on the user's explicit trigger only. Still synthetic input, not a trusted HID device; macOS needs an Accessibility grant, Windows/Linux need no signing for local use (distribution signing is a separate step).",
  },
  linux: {
    mechanism: "uinput (/dev/uinput)",
    needs: [
      "Access to /dev/uinput (uinput group membership or a udev rule the user approves).",
      "A small native helper (C, or Node with a native binding) that opens /dev/uinput, creates a virtual keyboard device, and writes EV_KEY input events.",
      "No kernel driver install: uinput is a standard kernel interface, but opening it still needs the device permission above.",
    ],
  },
  windows: {
    mechanism: "SendInput (Win32)",
    needs: [
      "A signed native helper (or the desktop app itself) calling SendInput with KEYBDINPUT events.",
      "No driver install: SendInput is a normal Win32 API, but it only works from a real process the user runs — never from a web page.",
      "The helper must run at the same (or higher) integrity level as the target app; typing into an elevated app from a non-elevated helper is blocked by UIPI.",
    ],
  },
  macos: {
    mechanism: "CGEvent (Core Graphics)",
    needs: [
      "A signed native helper (or the desktop app itself) posting CGEvent keyboard events via CGEventPost.",
      "Accessibility permission: the user must explicitly grant it in System Settings → Privacy & Security → Accessibility — macOS will not allow synthetic key events without it.",
      "No driver install; the permission prompt is the gate, and the user can revoke it at any time.",
    ],
  },
  never: [
    "Never type into an app the user did not explicitly target.",
    "Never run unattended, on a schedule, or without the user present.",
    "Never use the helper to drive another person's computer or session.",
    "Never claim the web app is a HID device: synthetic DOM events have isTrusted=false and stay inside the page.",
  ],
} as const;
