//! OS-level keyboard input for the desktop shell (enigo).
//!
//! Honest limits — read before using:
//! - This is OS-level synthetic input, NOT a trusted HID device.
//!   There is no way for a userspace program to produce trusted
//!   (`isTrusted: true`) keystrokes; enigo posts synthetic events
//!   through XTest (Linux), SendInput (Windows) or CGEvent (macOS).
//!   The web app's synthetic DOM events are `isTrusted: false` for
//!   the same reason, and nothing here changes that.
//! - It types into whatever window is focused. The desktop app only
//!   calls these commands when the user explicitly triggers typing
//!   (the "tauri" keyboard driver, or a menu action), and the user
//!   must focus the target app first. There is no unattended,
//!   scheduled, or background typing.
//! - macOS needs an Accessibility grant (System Settings → Privacy
//!   & Security → Accessibility) or CGEvent posting is refused.
//!   Windows needs no signing for local use, but typing into an
//!   elevated app from a non-elevated helper is blocked by UIPI.
//!   Linux needs an X11 session (enigo uses XTest); Wayland-only
//!   sessions without XWayland will not receive the keystrokes.

use enigo::{Direction, Enigo, Key, Keyboard, Settings};

fn new_enigo() -> Result<Enigo, String> {
    Enigo::new(&Settings::default()).map_err(|e| format!("enigo: {e}"))
}

/// Type `text` into the focused window, one key at a time.
/// The web app paces the calls (human delays, bursts, typo +
/// correction); this function just types what it is given.
pub fn type_text(text: &str) -> Result<(), String> {
    let mut enigo = new_enigo()?;
    enigo.text(text).map_err(|e| format!("enigo text: {e}"))
}

fn key_for_name(name: &str) -> Option<Key> {
    Some(match name {
        "Enter" => Key::Return,
        "Tab" => Key::Tab,
        "Backspace" => Key::Backspace,
        "Delete" => Key::Delete,
        "ArrowLeft" => Key::LeftArrow,
        "ArrowRight" => Key::RightArrow,
        "ArrowUp" => Key::UpArrow,
        "ArrowDown" => Key::DownArrow,
        "Escape" => Key::Escape,
        "Space" => Key::Space,
        "Home" => Key::Home,
        "End" => Key::End,
        "PageUp" => Key::PageUp,
        "PageDown" => Key::PageDown,
        // Anti-idle pulse key (see src/lib/antiIdle.ts): F15 is
        // normally unbound on every OS, so pressing it types no
        // character and triggers no shortcut — it only registers
        // as keyboard activity, which is what resets an OS idle
        // timer. enigo maps it on Linux (X11 F15), Windows
        // (VK_F15) and macOS (kVK_F15).
        "F15" => Key::F15,
        _ => return None,
    })
}

pub fn press_key(name: &str) -> Result<(), String> {
    let key = key_for_name(name)
        .ok_or_else(|| format!("unsupported key: {name}"))?;
    let mut enigo = new_enigo()?;
    enigo
        .key(key, Direction::Click)
        .map_err(|e| format!("enigo key: {e}"))
}

fn press_with_modifier(key: Key) -> Result<(), String> {
    let mut enigo = new_enigo()?;
    enigo
        .key(Key::Control, Direction::Press)
        .map_err(|e| format!("enigo ctrl press: {e}"))?;
    let result = enigo.key(key, Direction::Click);
    let _ = enigo.key(Key::Control, Direction::Release);
    result.map_err(|e| format!("enigo shortcut: {e}"))
}

/// Ctrl+S / Ctrl+Z / Ctrl+F in the focused window.
pub fn press_shortcut(shortcut: &str) -> Result<(), String> {
    let key = match shortcut {
        "save" => Key::Unicode('s'),
        "undo" => Key::Unicode('z'),
        "find" => Key::Unicode('f'),
        _ => return Err(format!("unsupported shortcut: {shortcut}")),
    };
    press_with_modifier(key)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Smoke test for the enigo backend. Requires a display
    /// (run under `xvfb-run` on a headless machine) and types
    /// into whatever window is focused — under Xvfb that is
    /// nothing, so the keystrokes go nowhere. It proves the
    /// backend can connect and post events; it does not prove
    /// any particular app receives them.
    #[test]
    #[cfg(target_os = "linux")]
    fn enigo_posts_keys_under_xvfb() {
        type_text("test").expect("enigo should type text");
        press_key("Enter").expect("enigo should press Enter");
        press_shortcut("save").expect("enigo should press Ctrl+S");
        // Anti-idle pulse: F15 must post without error — it is
        // the key the desktop app presses once a minute while a
        // session is active to keep the keyboard from idling.
        press_key("F15").expect("enigo should press F15");
        assert!(press_key("NoSuchKey").is_err());
        assert!(press_shortcut("nope").is_err());
    }
}
