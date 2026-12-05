// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod keyboard;
// The sidecar only runs in release builds (`tauri dev` loads the
// Next dev server from devUrl instead), so in debug builds this
// module's items are unused by design.
#[cfg_attr(debug_assertions, allow(dead_code))]
mod server;

use serde::Serialize;
use std::process::Child;
use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{TrayIcon, TrayIconBuilder};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};

struct AppState {
    /// The sidecar Next.js server, when we started it ourselves.
    server_child: Mutex<Option<Child>>,
    server_port: Mutex<Option<u16>>,
    /// Set when the user picks Quit from the tray, so closing the
    /// window actually exits instead of hiding to the tray.
    quitting: Mutex<bool>,
    /// The tray icon itself, kept alive for the life of the app —
    /// dropping the handle removes the icon from the tray.
    tray: Mutex<Option<TrayIcon>>,
    /// The tray's "Always on top" checkbox, so the web app can
    /// keep it in sync when the pin is toggled from the TopBar.
    always_on_top_item: Mutex<Option<CheckMenuItem<tauri::Wry>>>,
}

#[derive(Serialize, Clone)]
struct ServerStatus {
    running: bool,
    port: Option<u16>,
    url: Option<String>,
}

#[tauri::command]
fn desktop_server_status(state: State<AppState>) -> ServerStatus {
    let port = *state.server_port.lock().unwrap();
    ServerStatus {
        running: port.is_some(),
        port,
        url: port.map(|p| format!("http://127.0.0.1:{p}/")),
    }
}

#[tauri::command]
fn desktop_set_always_on_top(
    app: AppHandle,
    state: State<AppState>,
    enabled: bool,
) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    window
        .set_always_on_top(enabled)
        .map_err(|e| format!("set always-on-top: {e}"))?;
    if let Some(item) = state.always_on_top_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(enabled);
    }
    Ok(())
}

#[tauri::command]
fn desktop_type_text(text: String) -> Result<(), String> {
    keyboard::type_text(&text)
}

#[tauri::command]
fn desktop_press_key(key: String) -> Result<(), String> {
    keyboard::press_key(&key)
}

#[tauri::command]
fn desktop_press_shortcut(shortcut: String) -> Result<(), String> {
    keyboard::press_shortcut(&shortcut)
}

fn stop_sidecar(state: &AppState) {
    let mut child = state.server_child.lock().unwrap();
    server::stop_server(&mut *child);
    *state.server_port.lock().unwrap() = None;
}

fn main() {
    let state = AppState {
        server_child: Mutex::new(None),
        server_port: Mutex::new(None),
        quitting: Mutex::new(false),
        tray: Mutex::new(None),
        always_on_top_item: Mutex::new(None),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // A second launch just focuses the window we already have.
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            desktop_server_status,
            desktop_set_always_on_top,
            desktop_type_text,
            desktop_press_key,
            desktop_press_shortcut
        ])
        .setup(|app| {
            // System tray: Show, Start/Pause/Stop coding, Always on
            // top, Quit. Coding actions are forwarded to the web app
            // as "desktop-action" events — the tray never drives a
            // session on its own.
            let show = MenuItem::with_id(app, "show", "Show CodeBona AI", true, None::<&str>)?;
            let start = MenuItem::with_id(app, "start-coding", "Start coding", true, None::<&str>)?;
            let pause = MenuItem::with_id(app, "pause-coding", "Pause / resume coding", true, None::<&str>)?;
            let stop = MenuItem::with_id(app, "stop-coding", "Stop coding", true, None::<&str>)?;
            let on_top = CheckMenuItem::with_id(
                app,
                "always-on-top",
                "Always on top",
                false,
                true,
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "quit", "Quit CodeBona AI", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &show,
                    &PredefinedMenuItem::separator(app)?,
                    &start,
                    &pause,
                    &stop,
                    &PredefinedMenuItem::separator(app)?,
                    &on_top,
                    &PredefinedMenuItem::separator(app)?,
                    &quit,
                ],
            )?;
            if let Some(state) = app.try_state::<AppState>() {
                *state.always_on_top_item.lock().unwrap() = Some(on_top.clone());
            }
            let icon = app.default_window_icon().cloned().ok_or_else(|| {
                std::io::Error::new(
                    std::io::ErrorKind::Other,
                    "no default window icon",
                )
            })?;
            let tray = TrayIconBuilder::new()
                .icon(icon)
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("CodeBona AI")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "start-coding" | "pause-coding" | "stop-coding" => {
                        let _ = app.emit(
                            "desktop-action",
                            serde_json::json!({ "action": event.id.as_ref() }),
                        );
                    }
                    "always-on-top" => {
                        // The checkbox itself toggles in the menu; the
                        // web app owns the state, so forward it there
                        // and let it call desktop_set_always_on_top.
                        let _ = app.emit(
                            "desktop-action",
                            serde_json::json!({ "action": "toggle-always-on-top" }),
                        );
                    }
                    "quit" => {
                        if let Some(state) = app.try_state::<AppState>() {
                            *state.quitting.lock().unwrap() = true;
                            stop_sidecar(&state);
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;
            if let Some(state) = app.try_state::<AppState>() {
                *state.tray.lock().unwrap() = Some(tray);
            }

            // Release build: start the local Next.js server and
            // point the window at it once it answers. The window
            // shows the loading page until then. In debug builds
            // (`tauri dev`) the window loads devUrl (the Next dev
            // server) instead — no sidecar.
            //
            // The spawn happens HERE, on the main thread — see
            // server::spawn_server: PR_SET_PDEATHSIG is tied to
            // the forking thread, so a worker-thread spawn would
            // kill the server as soon as that thread returned.
            // Only the wait + navigate run on a worker thread.
            #[cfg(not(debug_assertions))]
            {
                let handle = app.handle().clone();
                let data_dir = handle
                    .path()
                    .app_data_dir()
                    .unwrap_or_else(|_| std::env::temp_dir().join("codebona-ai"));
                if let Err(e) = std::fs::create_dir_all(&data_dir) {
                    eprintln!("[codebona] cannot create app data dir {}: {e}", data_dir.display());
                } else {
                    let resource_dir = handle.path().resource_dir().unwrap_or_default();
                    match server::spawn_server(&data_dir, &resource_dir) {
                        Ok(spawned) => {
                            let port = spawned.port;
                            let state = handle.state::<AppState>();
                            *state.server_child.lock().unwrap() = spawned.child;
                            *state.server_port.lock().unwrap() = Some(port);
                            std::thread::spawn(move || {
                                if server::wait_for_server(
                                    port,
                                    std::time::Duration::from_secs(45),
                                ) {
                                    let url = format!("http://127.0.0.1:{port}/");
                                    if let Some(window) = handle.get_webview_window("main") {
                                        match url::Url::parse(&url) {
                                            Ok(target) => {
                                                if let Err(e) = window.navigate(target) {
                                                    eprintln!("[codebona] cannot navigate to {url}: {e}");
                                                }
                                            }
                                            Err(e) => {
                                                eprintln!("[codebona] bad server url {url}: {e}");
                                            }
                                        }
                                    }
                                } else {
                                    eprintln!("[codebona] the local server did not answer on http://127.0.0.1:{port} within 45s");
                                    let state = handle.state::<AppState>();
                                    stop_sidecar(&state);
                                }
                            });
                        }
                        Err(e) => {
                            eprintln!("[codebona] local server failed to start: {e}");
                        }
                    }
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window hides it to the tray instead of
            // quitting — the local server keeps running so a coding
            // session is not killed by an accidental close. Quit
            // from the tray (or Cmd/Ctrl+Q) exits for real.
            if let WindowEvent::CloseRequested { api, .. } = event {
                let quitting = window
                    .state::<AppState>()
                    .quitting
                    .lock()
                    .map(|g| *g)
                    .unwrap_or(true);
                if !quitting {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building the Tauri application")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                if let Some(state) = app.try_state::<AppState>() {
                    stop_sidecar(&state);
                }
            }
        });
}
