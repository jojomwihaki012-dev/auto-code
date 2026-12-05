# CodeBona AI — desktop shell (Tauri)

The desktop app is a Tauri 2 shell around the same Next.js app that
runs in the browser. It is **not** a static export: auto-code is a
serverful app (API routes, scrypt auth, a file database, M-Pesa,
Gemini Live mode), so the shell runs the production Next.js server
as a local child process ("sidecar") and shows it in a native window.

The shell lives in `src-tauri/` at the repo root (the conventional
Tauri layout); this folder is the user-facing guide for it.

## What the desktop app adds over the browser

- **A real window + system tray.** Closing the window hides it to
  the tray instead of quitting, so an accidental close never kills
  a coding session. Tray menu: Show, Start / Pause / Stop coding,
  Always on top, Quit.
- **Always-on-top pin** for code-only mode (TopBar pin, desktop only).
- **OS-level typing** (the "Desktop (Tauri)" keyboard driver):
  keystrokes are forwarded to the shell, which types them with
  `enigo` into the focused window. See "Typing into other apps"
  below — it is still synthetic input, not a trusted HID device.
- **Its own data directory.** The sidecar runs with
  `CODEBONA_DATA_DIR` set to the Tauri app-data folder, so desktop
  accounts and workspaces live outside the git repo checkout.
  The web app is unchanged when `CODEBONA_DATA_DIR` is unset.
- **Single instance.** Launching the app twice focuses the window
  you already have.

## Run in dev

Prerequisites: Node 20+, Rust (stable, via rustup), and on Linux
the Tauri system libraries:

```sh
# Ubuntu / Debian
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev
```

```sh
npm install
npx @tauri-apps/cli dev
# or: cargo install tauri-cli --version "^2" && cargo tauri dev
```

`tauri dev` starts the Next dev server (`npm run dev`) and opens
it in a Tauri window at `http://localhost:3000`. No sidecar is
started in dev — the window loads `devUrl` directly. Hot reload
works the same as in the browser.

## Build an unsigned local installer

```sh
node scripts/package-desktop.mjs   # builds Next.js, copies the standalone server into src-tauri/resources/next-app/
npx @tauri-apps/cli build           # .deb / .AppImage on Linux, .dmg on macOS, .msi on Windows
```

Two things the packaging script does that are easy to miss:

- **It builds with webpack, not Turbopack** (`npx next build
  --webpack`). Turbopack stays the default for `npm run build`
  (dev / CI on bigger machines), but a cold Turbopack build of
  this app does not fit in a 6 GB machine — it is OOM-killed
  every time — while the webpack build fits. The PostCSS config
  (`postcss.config.mjs`) is what makes Tailwind v4 work under
  webpack; Turbopack ignores it.
- **It copies `.next/static` into the standalone output**
  (`scripts/copy-static.mjs`, also wired as a `postbuild`
  step). Next 16's standalone output — Turbopack and webpack
  alike — does not include `.next/static`, so without this the
  server 404s every JS/CSS chunk and the app renders unstyled.
  The script also copies `public/` (Turbopack's standalone
  omits that too — without it, self-hosted Monaco 404s) and
  prunes what must never ship: `data/` (the account database —
  bundling it would leak password hashes into every installer),
  `.codebona-workspace/`, `src-tauri/` build artefacts, and
  sharp's musl builds (`@img/sharp-*-linuxmusl-x64`), which
  break the AppImage step (linuxdeploy cannot resolve
  `libc.musl-x86_64.so.1`).

The installer is **unsigned** — it runs fine on the machine that
built it, and on Linux it installs like any local package. The
bundled app starts its own server from
`next-app/server.js` on the first free port near 3100 (reusing a
server that is already listening), waits for it to answer, then
opens the window on it. On quit the server is stopped cleanly.
Server output goes to `codebona-server.log` in the app-data
folder (see below).

## Signing / notarisation — still needed for distribution

This repo ships no certificates, no signing keys, and no
auto-update keys. The updater itself is now wired (see below), but
signing a release needs accounts and certificates that do not exist
yet. The full checklist — what to buy, the exact GitHub secret
names, how to trigger a release, and how to verify a signed build
— is in **[desktop/DISTRIBUTION.md](./DISTRIBUTION.md)**.

Short version:

- **macOS:** an Apple Developer ID Application certificate,
  `cargo tauri build` with signing configured, then notarisation
  (`xcrun notarytool`) and stapling. Without it, macOS Gatekeeper
  blocks the app on other machines ("cannot be opened because the
  developer cannot be verified").
- **Windows:** a code-signing certificate (or Azure Trusted
  Signing) for the `.msi`/`.exe`, otherwise SmartScreen warns.
  The workflow reads it from the `WINDOWS_CERTIFICATE` secret.
- **Linux:** no signing is required for `.deb` / `.AppImage`
  distribution; publish the package and its checksum
  (`node scripts/checksums.mjs`).
- **Auto-update:** wired up now — the Rust side registers the
  updater plugin, the config points at the GitHub Releases feed
  with the app's public key, and the workspace checks on launch
  (desktop only) and shows an "Update available" banner. It only
  works once a release publishes a signed `latest.json`, which
  needs the `TAURI_SIGNING_PRIVATE_KEY` secret in CI (the private
  key itself lives outside the repo — see DISTRIBUTION.md).

## Typing into other apps (the "Desktop (Tauri)" driver)

In the session settings, pick the **Desktop (Tauri)** keyboard
driver (only offered inside the desktop app). Keystrokes then go
to the shell's Rust `enigo` commands and are typed into **whatever
window is focused** — so focus the target app first, then start
the session. Human pacing (variable delays, bursts, typo +
correction) is done by the web app before each keystroke; the Rust
side just types what it is given, one key at a time, and only when
the user explicitly triggers it. There is no unattended,
scheduled, or background typing.

Honest limits:

- `enigo` input is OS-level but **still synthetic** — it cannot
  produce trusted (`isTrusted: true`) keystrokes, and no userspace
  program can. A web page cannot create a trusted HID device at
  all; the desktop shell is the strongest honest option.
- **macOS:** grant Accessibility permission — System Settings →
  Privacy & Security → Accessibility → enable CodeBona AI — or
  macOS refuses the key events. The permission can be revoked at
  any time.
- **Windows:** no signing needed for local use, but typing into an
  elevated app from a non-elevated CodeBona is blocked by UIPI —
  run CodeBona as administrator if the target needs it.
- **Linux:** needs an X11 session (enigo uses XTest). A
  Wayland-only session without XWayland will not receive the
  keystrokes. No `uinput` access is needed for this path.
- It never types into an app you did not focus, never runs
  unattended, and never touches another person's computer.

## Where desktop data lives

- Linux: `~/.local/share/com.codebona.ai/` (Tauri app-data dir)
- macOS: `~/Library/Application Support/com.codebona.ai/`
- Windows: `%APPDATA%\com.codebona.ai\`

Inside it: `data/codebona-db.json` (accounts), `.codebona-workspace/`
(user projects, task record, keep-alive state), and
`codebona-server.log` (the sidecar's output — read this first if
the window stays on "Starting the local coding server…").

## Troubleshooting

- **Window stays on the loading screen:** the sidecar did not
  answer within 45s. Check `codebona-server.log` in the app-data
  folder, and make sure nothing else is using ports 3100–3109.
  A server already listening on one of those ports is reused.
- **App renders unstyled (plain text, no layout):** the
  standalone server is missing `.next/static` — run
  `node scripts/copy-static.mjs` (or rebuild through
  `scripts/package-desktop.mjs`, which does it for you).
- **AppImage build fails in `linuxdeploy`:** on a machine
  without FUSE, Tauri's automated AppImage step fails. Run
  linuxdeploy manually against the AppDir
  (`target/release/bundle/appimage/CodeBona AI.AppDir`) with
  `APPIMAGE_EXTRACT_AND_RUN=1` — that produces the same
  `.AppImage`. Also make sure the AppDir does not contain
  sharp's musl builds (see the packaging notes above).
- **Server keeps running after the app is killed:** it
  shouldn't — the sidecar is started with `PR_SET_PDEATHSIG`,
  so the kernel kills it when the desktop app dies. If you see
  an orphaned `next-server` on port 3100, it is from a build
  before that fix; kill it and restart the app. One gotcha
  behind that fix: `PR_SET_PDEATHSIG` is tied to the thread
  that forks the child, so the server must be spawned on the
  main thread (`server::spawn_server` is called from `setup`,
  with only the wait-and-navigate on a worker thread). Spawning
  from a worker thread kills the server the moment that thread
  returns — the first version of this code did exactly that.
- **AppImage fails with "found N ERROR(S) in the AppDir":**
  appimagetool requires the AppDir, icon and `.desktop` file
  to be world-readable. If your shell runs with umask 0007
  (as in this VM), files come out 0660 and the build refuses.
  Fix: `chmod -R a+rX` on the AppDir, then run linuxdeploy
  again. The same umask is also why the automated AppImage
  step can fail — see the FUSE note above.
- **Screenshot under Xvfb looks doubled:** in this VM the
  landing page renders styled but appears twice side by side
  in an Xvfb screenshot. The page itself is fine — every
  element appears once in the source, and the same page was
  verified clean at 1440px in Chromium (0px overflow). It is
  a WebKitGTK/Xvfb display artefact, not an app layout bug.
- **`/tmp` fills up:** AppImage extraction uses `/tmp` by
  default. If `/tmp` is a small tmpfs, set `TMPDIR` to a
  directory on a bigger disk before running an AppImage.
- **`cargo tauri build` fails on missing webkit2gtk / gtk:**
  install the system libraries listed under "Run in dev".
- **Typing does nothing in the target app:** check the driver is
  "Desktop (Tauri)" in the session settings, the target app is
  focused (not the CodeBona window), and on macOS that
  Accessibility is granted.
- **Two CodeBona windows:** the second launch focuses the first
  (single-instance). Kill the first from the tray → Quit if it
  is stuck.
