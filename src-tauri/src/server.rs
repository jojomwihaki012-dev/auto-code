//! Local Next.js server lifecycle for the desktop shell.
//!
//! auto-code is a serverful Next.js app (API routes, scrypt auth,
//! a file database, M-Pesa, Gemini Live mode), so it cannot be a
//! static export. The desktop app therefore runs the production
//! server as a local child process and shows it in the Tauri
//! window. The server only ever binds 127.0.0.1 and is only
//! reachable from this machine.
//!
//! How the server is started, in order:
//! 1. Packaged build: `<resource-dir>/resources/next-app/server.js`
//!    — the standalone Next.js output, copied there by
//!    `scripts/package-desktop.mjs` before `cargo tauri build`.
//!    (Tauri's `resource_dir()` on Linux is the lib dir, e.g.
//!    `/usr/lib/CodeBona AI`, and bundled resources live under
//!    its `resources/` subfolder — NOT directly under it.)
//! 2. Built checkout: `<app-dir>/.next/standalone/server.js`.
//! 3. Fallback: `npm run start -- -p <port>` from the app dir
//!    (needs a prior `npm run build`).
//! In `tauri dev` (debug build) no sidecar is started at all —
//! the window loads the Next dev server from `devUrl` instead.
//!
//! The server runs with `CODEBONA_DATA_DIR` set to the Tauri
//! app-data directory, so desktop accounts and workspaces live
//! outside the git repo checkout. Its stdout/stderr go to
//! `codebona-server.log` in the same app-data directory.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
#[cfg(target_os = "linux")]
use std::os::unix::process::CommandExt;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

pub const DEFAULT_PORT: u16 = 3100;

/// Find a free localhost port, starting at `start` and trying the
/// next 10 ports. Returns the first port nobody is listening on.
pub fn find_free_port(start: u16) -> Option<u16> {
    for port in start..start + 10 {
        if TcpListener::bind(("127.0.0.1", port)).is_ok() {
            return Some(port);
        }
    }
    None
}

/// True if something on `port` answers an HTTP GET with a 2xx/3xx.
pub fn server_responding(port: u16) -> bool {
    let mut stream = match TcpStream::connect(("127.0.0.1", port)) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
    if stream
        .write_all(b"GET / HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n")
        .is_err()
    {
        return false;
    }
    let mut buf = [0u8; 512];
    match stream.read(&mut buf) {
        Ok(n) => {
            let head = String::from_utf8_lossy(&buf[..n]);
            head.starts_with("HTTP/1.1 2")
                || head.starts_with("HTTP/1.0 2")
                || head.starts_with("HTTP/1.1 3")
                || head.starts_with("HTTP/1.0 3")
        }
        Err(_) => false,
    }
}

/// Wait up to `timeout` for the server on `port` to answer.
pub fn wait_for_server(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if server_responding(port) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    server_responding(port)
}

/// Resolve the app directory: the checkout that contains
/// `package.json`. `CODEBONA_APP_DIR` wins; otherwise walk up from
/// the current executable; in debug builds fall back to the crate
/// manifest's parent (the repo root).
pub fn resolve_app_dir() -> Option<PathBuf> {
    if let Ok(dir) = std::env::var("CODEBONA_APP_DIR") {
        let p = PathBuf::from(dir);
        if p.join("package.json").exists() {
            return Some(p);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut dir = exe.parent().map(|p| p.to_path_buf());
        for _ in 0..4 {
            if let Some(d) = dir.clone() {
                if d.join("package.json").exists() {
                    return Some(d);
                }
                dir = d.parent().map(|p| p.to_path_buf());
            }
        }
    }
    #[cfg(debug_assertions)]
    {
        let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        if let Some(parent) = manifest.parent() {
            if parent.join("package.json").exists() {
                return Some(parent.to_path_buf());
            }
        }
    }
    None
}

pub struct SpawnedServer {
    /// The child process, if we started one. None when we reused
    /// a server that was already listening (we leave those alone).
    pub child: Option<Child>,
    pub port: u16,
}

/// Start (or reuse) the local server on a free port near 3100.
/// `data_dir` is passed through as CODEBONA_DATA_DIR, and the
/// server log is written to `data_dir/codebona-server.log`.
///
/// This only forks the server — it does NOT wait for it to
/// answer; call `wait_for_server` separately. The split matters:
/// this function MUST run on the main thread. On Linux the child
/// is started with PR_SET_PDEATHSIG (see below), and that signal
/// is delivered when the thread that forked the child exits. Spawning from a short-lived worker thread kills the
/// server the moment that thread returns — which is exactly what
/// happened the first time this was wired up. The main thread
/// lives for the whole life of the app, so the server only gets
/// the death signal when the app itself dies.
pub fn spawn_server(data_dir: &PathBuf, resource_dir: &PathBuf) -> Result<SpawnedServer, String> {
    // If a server is already answering on 3100..3109, reuse it
    // instead of starting a second one (e.g. the user already has
    // `npm run start` running).
    for port in DEFAULT_PORT..DEFAULT_PORT + 10 {
        if server_responding(port) {
            return Ok(SpawnedServer {
                child: None,
                port,
            });
        }
    }
    let port = find_free_port(DEFAULT_PORT)
        .ok_or_else(|| "no free localhost port near 3100".to_string())?;

    let app_dir = if resource_dir
        .join("resources")
        .join("next-app")
        .join("package.json")
        .exists()
    {
        // Installed layout: there is no checkout to walk up to, but
        // the packaged standalone output carries its own
        // package.json. Without this, the installed app (/usr/bin)
        // could never resolve an app dir and was stuck on the
        // loading screen even though its server was bundled
        // right next to it.
        resource_dir.join("resources").join("next-app")
    } else {
        resolve_app_dir().ok_or_else(|| {
            "could not find the CodeBona app directory (no package.json found)".to_string()
        })?
    };

    let log_path = data_dir.join("codebona-server.log");
    let log_file = std::fs::File::create(&log_path)
        .map_err(|e| format!("cannot create server log {}: {e}", log_path.display()))?;
    let log_err = log_file
        .try_clone()
        .map_err(|e| format!("cannot clone server log handle: {e}"))?;

    // Prefer the packaged / built standalone server; fall back to
    // `npm run start` from the checkout.
    let packaged = resource_dir
        .join("resources")
        .join("next-app")
        .join("server.js");
    let built = app_dir.join(".next").join("standalone").join("server.js");
    let standalone = if packaged.exists() {
        Some(packaged)
    } else if built.exists() {
        Some(built)
    } else {
        None
    };

    let mut cmd = if let Some(server_js) = standalone {
        let mut c = Command::new("node");
        c.arg(&server_js);
        // Run from the standalone directory itself: the server
        // reads codebona-library-agent.json and serves public/
        // relative to its working directory.
        c.current_dir(
            server_js
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or(app_dir.clone()),
        );
        c
    } else {
        let mut c = Command::new("npm");
        c.args(["run", "start", "--", "-p", &port.to_string()]);
        c.current_dir(app_dir.clone());
        c
    };
    cmd.env("PORT", port.to_string());
    cmd.env("HOSTNAME", "127.0.0.1");
    cmd.env("CODEBONA_DATA_DIR", data_dir);
    cmd.env("NODE_ENV", "production");
    // Kill the server with the parent: a SIGTERM/SIGKILL to the
    // desktop app bypasses Tauri's exit event, so without this the
    // sidecar would be orphaned and keep serving on its port.
    // PR_SET_PDEATHSIG makes the kernel send SIGTERM to the child
    // when the parent dies; the getppid check closes the tiny
    // fork/exec race (parent dying before the prctl lands).
    //
    // Linux only: prctl(2) and PR_SET_PDEATHSIG do not exist on
    // macOS or Windows, so this block is gated to Linux — without
    // the gate the crate does not compile on those targets (this
    // was the v0.1.1 macOS/Windows CI failure). On macOS/Windows
    // the server is still stopped by the normal quit path
    // (stop_sidecar on window close / tray Quit / ExitRequested);
    // only the SIGKILL backstop is missing, so a force-killed app
    // could leave the server running until it is killed.
    #[cfg(target_os = "linux")]
    unsafe {
        cmd.pre_exec(|| {
            libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
            if libc::getppid() == 1 {
                std::process::exit(1);
            }
            Ok(())
        });
    }
    cmd.stdout(Stdio::from(log_file));
    cmd.stderr(Stdio::from(log_err));

    let child = cmd
        .spawn()
        .map_err(|e| format!("failed to start the local server: {e}"))?;

    Ok(SpawnedServer {
        child: Some(child),
        port,
    })
}

/// Stop a server we started. A reused server is left alone.
pub fn stop_server(child: &mut Option<Child>) {
    if let Some(mut c) = child.take() {
        let _ = c.kill();
        let _ = c.wait();
    }
}
