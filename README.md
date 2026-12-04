# CodeBona AI — Autonomous Coding Workspace

Describe what you want to build and let CodeBona AI plan it, write the
code, run it, and preview it live — in timed, focused coding sessions.

- **Landing page** (`/`) — hero, product preview, features, how it works,
  agent modes, pricing teaser, and FAQ.
- **Workspace** (`/workspace`) — autonomous coding IDE: Monaco editor,
  file explorer, terminal, AI activity feed, and live website preview.
- **Pricing** (`/pricing`) — 30-minute free trial, then KES 1,500 / 30 days
  paid with M-Pesa (STK Push or manual Paybill/Till receipt).
- **Auth** (`/login`) — email + password accounts; first registered user
  becomes admin (or set `ADMIN_EMAIL`).
- **Admin** (`/admin`) — users, subscription grants, price setting, and
  M-Pesa payment approval.
- **Guide** (`/guide`) and **Security** (`/security`) — how to use the
  product, and privacy / terms / refund policies.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build (must pass clean)
npm run lint       # ESLint — must pass with zero errors/warnings
npm start          # serve the production build
```

## How the agent works

The workspace picks the best available agent mode automatically:

| Mode | When | What it does |
| --- | --- | --- |
| **Live Agent** | `GEMINI_API_KEY` is set | Gemini model plans and writes real project files, runs permitted commands, saves progress |
| **Library Agent** | No API key | Matches your task against 23 recipes / 11 templates in `codebona-library-agent.json` and writes real files — no key needed |
| **Demo Mode** | Neither available | Simulated session so you can explore the editor, timer, and preview |

Sessions run on a work/rest rhythm (default 60 min work / 3 min rest,
90 min–10 h total) with a full-screen coding mode, wake lock, VS Code
Bridge (`ws://127.0.0.1:4545`, see `vscode-extension/`), and Local Folder
Sync via the File System Access API. Work autosaves per user and exports
as a `.zip` from the account menu.

## Human Mode — typing like a person, keyboard automation

Human Mode is **on by default** for Demo and Library sessions (and
Live steps too). Instead of pasting whole blocks, the agent types
key by key in the editor, the way a user would:

- **Human typing engine** (`src/lib/humanTyping.ts`) — variable
  per-key delays from a WPM preset (Slow ~25, Natural ~45, Fast
  ~65 WPM), fast bursts, longer pauses at line breaks / punctuation /
  brackets, and an occasional typo (~1–2% of letters) typed, then
  fixed with Backspace. The finished text is always exactly correct;
  newlines are Enter presses and indentation is typed out as spaces.
- **Keyboard automation** (`src/lib/keyboardAutomation.ts`) — agent
  edits are expressed as keyboard actions: type text, Enter, Tab,
  Backspace/Delete, arrow navigation, Ctrl+S (save), Ctrl+Z (undo),
  Ctrl+F (find). They run through a Monaco keyboard driver that
  focuses the editor and moves the visible caret; when Typing
  display is Visible, the interesting steps (Enter, Backspace,
  Ctrl+S) are logged in the AI Activity feed as `keyboard` events.
  By default (Invisible) those steps are not logged.
- **Controls** — the “Human Mode” switch and speed buttons are in the
  editor header, on desktop and on mobile (the header wraps, so
  nothing is hidden on a phone). While typing is in progress there are Pause typing /
  Resume typing / Stop typing controls; stopping keeps the partial
  text and pauses the session, so resuming continues from the same
  place. Pausing/stopping the session pauses typing too. Turn Human
  Mode off and code is applied instantly, as before. Your Human Mode
  setting, typing speed, “Stop after file” choice, and Typing display
  choice are remembered in localStorage on this device and shared
  with VS Code.
- **Stop after current file** — off by default. Turn it on in the
  editor header (“Stop after file”) and the session stops cleanly,
  with a final save, when the current file completes, instead of
  auto-selecting the next task and typing indefinitely.
- **Coding length** — choose Short, Long (default), or Full project
  when you start a session (in the session settings). Short is the
  original short recipe; Long is the full expanded file — every
  recipe is several hundred lines / several thousand characters
  (the whole library is ~204,000 characters, vs ~9,700 before);
  Full project also types the task’s supporting files (types, data,
  tests). A task is only marked done when all of its files are
  complete, so it is never marked done early and never repeats.
- **Autosave** — while a session is running the workspace saves
  shortly after typing pauses, at least every 10 seconds during long
  runs, and always when a file completes or you stop or pause, so the
  server-side saved state stays up to date. If the editor fails to
  load (CDN unreachable), a dismissible warning banner is shown
  while a session is typing instead of a full-screen cover, so the
  status bar and progress stay visible.
- **Full-screen coding** — when a session starts, the editor opens
  full-screen (`FullScreenCodingMode`) and fills the viewport. Both
  editors sync to Monaco incrementally (`src/lib/editorSync.ts`:
  one minimal edit per change instead of replacing the whole model),
  so the view scrolls with the caret down a long file instead of
  jumping back to the top. Esc leaves full-screen coding.
- **Code-only screen (on by default while coding)** — while a
  session is coding, only code is on the screen: no navigation,
  panels, editor header, terminal, activity feed, status bar, or
  labels — the Monaco editor alone fills the whole viewport, and
  the normal workspace chrome is not rendered at all. Esc exits
  back to the normal workspace (the session keeps typing); the
  code icon in the editor header goes back in. While it is on,
  Ctrl/Cmd+Alt+P pauses or resumes typing and Ctrl/Cmd+Alt+X
  stops typing, and a small icon-only exit control appears on
  hover. Turn it off in the session settings and sessions run in
  the normal workspace. When a session stops or finishes, the
  normal workspace returns on its own. If Monaco cannot load
  (CDN unreachable), the code is shown as plain text in the
  code-only view instead, so the screen still holds only code.
  The setting is remembered on this device.
- **Typing display — Invisible by default** — the code still types
  key by key, but the code area shows no “Human typing” badge, no
  live WPM / current key, no “Typing:” status-bar indicator, and no
  typing keyboard steps in the Activity feed; it looks like a normal
  editor. The “Typing hidden” switch in the editor header turns
  Typing display to Visible, which brings the badge (key being
  pressed, live WPM), the status-bar line, and the Backspace /
  Ctrl+S feed steps back. The choice is remembered on this device.
- **Task library** — a persistent record of done tasks
  (`GET/POST /api/agent/tasks`, stored per user server-side under
  `.codebona-workspace/users/<id>/tasks.json`, seeded from the 23
  library recipes). The agent never picks a done task twice in a
  cycle; when every task is done, a new cycle starts (marked clearly
  in the terminal and activity feed) and the list resets. Done /
  pending tasks are shown in the right panel under “Task Library”.
- **Keep-alive — long sessions stay alive** — while a session runs
  (`src/lib/keepAlive.ts`, `POST /api/agent/keep-alive`): a small
  heartbeat every 30s (one tiny server record, no file content),
  the Screen Wake Lock held for the whole session (re-acquired when
  the tab becomes visible again), and a typing resume state saved
  throttled as typing goes. A reload, tab close or network drop
  mid-file offers “Resume coding” in the normal workspace and
  picks up exactly where typing stopped — the full file is
  regenerated from the library recipe and the saved text must be a
  prefix of it, otherwise the file is retyped from scratch. A
  work/rest break pauses typing cleanly at the current keystroke
  and resumes it automatically after the rest; a Long file is
  never restarted mid-way. The top bar shows “Alive · 12s ago”
  while a session runs (normal workspace only, never in code-only
  mode). Turn it off in the session settings (“Keep coding alive”)
  and the heartbeat and wake lock stop; auto-save still runs. It
  cannot keep a closed browser or a shut-down computer alive, and
  it never extends a trial or subscription — if access ends
  mid-session the heartbeat reports it and the session stops
  cleanly, with the typed code saved. If the Wake Lock API is
  unavailable or denied, a silent-audio fallback (gain 0, nothing
  heard) is tried; it is honestly a weak fallback and may not stop
  the screen sleeping — the resume state is the real safety net.
- **Keyboard drivers — how keystrokes reach the editor** — the
  session settings offer three drivers (`src/lib/keyboardAutomation.ts`,
  persisted, default "monaco"): **Monaco** sends keystrokes through
  the editor itself (most reliable in this app); **Synthetic events**
  dispatches real DOM `KeyboardEvent`s to the editor element —
  keydown, keypress (character keys only), keyup, with correct
  `key`/`code`/`keyCode`/`which` and modifiers for Enter, Tab,
  Backspace, arrows, Ctrl+S/Ctrl+Z/Ctrl+F, in the same human-timing
  order as the typer. They are observable by any DOM listener, but
  they are synthetic (`isTrusted: false`), Monaco does not insert
  text from them, and they cannot type into other apps — the file
  state is still updated by the caller from the typing events.
  **HID is unavailable in the web app** and shown disabled in the
  settings: a browser page cannot create a trusted OS-level HID
  device. `src/lib/hidKeyboard.ts` defines the `HidKeyboardDriver`
  interface and the only implementation the web can honestly offer
  (`NoOpHidKeyboardDriver`, always unavailable), plus the design for
  the desktop follow-up: Linux uinput, Windows SendInput, macOS
  CGEvent — each needing a signed native helper and the user's
  explicit permission (macOS Accessibility permission), typing only
  into the app the user explicitly targeted. No kernel driver is
  installed by the web app. Whichever driver is picked, keep-alive,
  code-only mode, invisible typing, long coding and auto-save all
  work the same.
- **VS Code** — the bridge shares the same settings
  (`humanSettings`: on/off, WPM, typo rate) and key actions
  (save/undo/find/enter) with `vscode-extension/`, so VS Code types
  at the same rhythm. See `vscode-extension/README.md`.

Human Mode only simulates typing speed/rhythm inside this app's own
editor. It does not claim the agent is a human, and it must not be
used to impersonate a person on any external site.

### Desktop / exe — what this is not (yet)

There is no desktop wrapper yet: the app is a Next.js web app (with
a PWA install prompt / service worker) plus the VS Code bridge
extension above. A real desktop app would need, as a follow-up:
a Tauri or Electron shell around the Next build (or a packaged
`next start` + a system tray/launcher), a signed installer, auto-
update, and — for true system-wide keyboard automation — an OS-level
input driver (e.g. `uinput` on Linux / `SendInput` on Windows /
CGEvent on macOS) with explicit user permission, instead of the
in-editor driver used here. That is deliberately out of scope for
this change.

## Configuration

Copy the variables you need into a local `.env.local` (never commit it):

```bash
# Required for the Live Agent (otherwise Library/Demo modes are used)
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash        # optional

# Auth — set a strong random value in production
AUTH_SECRET=...
ADMIN_EMAIL=admin@example.com        # optional: this email registers as admin

# M-Pesa Daraja (STK Push) — without these, only manual payment is offered
MPESA_CONSUMER_KEY=...
MPESA_CONSUMER_SECRET=...
MPESA_SHORTCODE=174379
MPESA_PASSKEY=...
MPESA_CALLBACK_URL=https://your-domain/api/payments/mpesa/callback
MPESA_ENV=sandbox                    # or: production
```

## Data & security notes

- User accounts, payments, and settings live in `data/codebona-db.json`
  (JSON file store). **That file is git-ignored on purpose** — it contains
  password hashes and must never be committed. The repo previously tracked
  one; if that history is still on GitHub, rotate the affected password
  and purge the file from git history before sharing the repo.
- Passwords are hashed with scrypt + per-user salts; sessions are signed
  `httpOnly` cookies. `AUTH_SECRET` defaults to a dev-only value — set a
  real one in production.
- Generated per-user workspaces live under `.codebona-workspace/`
  (also git-ignored).
- The agent command endpoint only runs an allowlist
  (`ls`, `pwd`, `node -v`, `npm -v`, `npm test`, `npm run build`,
  `npx tsc --noEmit`) inside the workspace directory.

## Tech stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4,
Monaco Editor, lucide-react, Google GenAI SDK, JSZip. No database — the
JSON file store above is the persistence layer.

## Project structure

```
src/app/            landing (/), workspace (/workspace), pricing, login,
                    guide, security, admin, not-found
src/app/api/        auth, agent (status/step/command/library/workspace/
                    autonomous/export), trial, payments (M-Pesa STK,
                    manual, callback, status), admin
src/components/     marketing (SiteNav, SiteFooter, IdePreview),
                    ide (TopBar, FileExplorer, CodeEditorPanel,
                    TerminalPanel, RightPanel, SessionConfigModal,
                    FullScreenCodingMode), CustomerCare
src/lib/            db, demoAgent, libraryAgent, sandbox, vscodeBridge,
                    localFolderSync, rateLimit, humanTyping,
                    keyboardAutomation, keepAlive, taskHistory
src/hooks/          useCodingSession (work/rest timer)
codebona-library-agent.json   23 recipes / 11 templates for Library Mode
vscode-extension/   VS Code bridge extension source
```

## What changed in the SaaS polish (branch `polish/saas-redesign`)

- New marketing landing page at `/`; the IDE moved to `/workspace`
  (all internal links updated). Shared sticky nav + footer everywhere.
- Fixed all lint errors (see `npm run lint`): ref written during render,
  set-state-in-effect in five places, missing effect dependencies,
  unused props/imports, dead “My Projects” button, and a modal that
  overwrote the user’s task every time it opened.
- Fixed the session timer calling `setStatus` inside a state updater,
  and a real access-control bug: revoking a user no longer leaves their
  trial active.
- Design system in `globals.css` (Inter + JetBrains Mono via
  `next/font`, shared button/card/input classes, focus states, reduced
  motion), per-page metadata, 404 page, and loading/error/empty states
  on pricing, login, and admin.
- Demo file templates updated from Tailwind v3 to v4 syntax.

Nothing in this branch is pushed or deployed — review it locally first.

## What changed in Human Mode (branch `feature/human-typing`)

- New `src/lib/humanTyping.ts` and `src/lib/keyboardAutomation.ts`
  (see “Human Mode” above); Human Mode is the default for Demo,
  Library, Live, and upload-retype flows, with a toggle, speed
  selector, and Pause/Resume/Stop typing controls in the editor.
- The VS Code extension shares the same Human Mode settings and key
  actions over the bridge, and simulates typo + correction in its
  `writeFile` path.
- Follow-up fixes on the same branch: autosave now fires on a
  trailing 1.2 s save, a 10 s max interval during long typing runs,
  and a flush on stop / pause / file completion; Human Mode, speed
  and “Stop after file” persist in localStorage and sync to VS Code;
  the Monaco load failure shows a dismissible banner while typing
  instead of a full-screen cover; the editor header wraps on mobile
  so all typing controls are reachable; “Stop after file” (off by
  default) stops the session cleanly after the current file.
- Second follow-up on the same branch: full-screen coding fills the
  viewport and scrolls with the caret (incremental Monaco sync in
  `src/lib/editorSync.ts` — no more jumping back to the top of a
  long file); a live “Human typing” badge shows the current key and
  WPM and the status bar shows the line being typed; a persistent
  server-side task record (`/api/agent/tasks`) means the agent never
  repeats a task until every task has been done once, with done /
  pending tasks shown in the right panel.
- Third follow-up on the same branch: Typing display is Invisible
  by default — the “Human typing” badge, live WPM / current key,
  “Typing:” status-bar indicator and typing keyboard steps in the
  Activity feed are hidden, so the code area looks like a normal
  editor while the code still types key by key underneath. A
  “Typing hidden/shown” switch in the editor header turns the
  indicators back on (Visible), and the choice is remembered.
- Fourth follow-up on the same branch: long coding. Every recipe
  in `codebona-library-agent.json` now has an expanded `longContent`
  (5,000–17,500 characters each, 123–394 lines), plus supporting
  `extraFiles` for 8 flagship recipes. A Coding length setting
  (Short / Long / Full project, default Long) lives in the session
  settings and is remembered per device; Full types the supporting
  files too, and a task is only marked done when all of its files
  are complete (`isLastStepForRecipeId` in `src/lib/libraryAgent.ts`).
- Fifth follow-up on the same branch: code-only screen. While a
  session is coding, only code is on screen — the workspace chrome
  (TopBar, panels, terminal, editor header, status bar) is not
  rendered at all and the fullscreen editor shows no pill, badge,
  button text, or editor word-widgets. Esc exits, Ctrl/Cmd+Alt+P
  pauses/resumes typing, Ctrl/Cmd+Alt+X stops typing, and an
  icon-only exit control appears on hover. The setting lives in
  the session settings and localStorage (default on); when it is
  off, sessions run in the normal workspace. If Monaco cannot
  load, the code is shown as plain text in the code-only view.
- Sixth follow-up on the same branch: coding activity keep-alive.
  A heartbeat (`POST /api/agent/keep-alive`, every 30s while a
  session runs), the Screen Wake Lock held for the whole session,
  and a typing resume state, so a Long file is never killed
  mid-typing by the screen sleeping, a hidden tab, a reload, or a
  network drop. A work/rest break pauses typing at the current
  keystroke and resumes it after the rest. The top bar shows
  “Alive · Xs ago” in the normal workspace. It cannot keep a
  closed browser alive and never extends a trial or subscription.
- Seventh follow-up on the same branch: virtual HID / synthetic
  keyboard events. A `SyntheticKeyboardDriver` sits alongside the
  `MonacoKeyboardDriver` in `src/lib/keyboardAutomation.ts` and
  dispatches real DOM keydown / keypress / keyup events to the
  focused editor element with correct key/code/keyCode/modifiers;
  the driver is selectable in the session settings (Monaco /
  Synthetic / In-memory, persisted, default Monaco) and HID is
  shown as unavailable in web. `src/lib/hidKeyboard.ts` scaffolds
  the desktop HID path honestly (`HidKeyboardDriver` interface +
  `NoOpHidKeyboardDriver` in the web app; Linux uinput, Windows
  SendInput, macOS CGEvent design, explicit user permission and a
  signed native helper only). Synthetic events have
  `isTrusted: false` and cannot type into other apps.
- Eighth follow-up on the same branch: self-hosted Monaco and
  productivity. Monaco now comes from the `monaco-editor` npm
  package, copied into `public/monaco/vs` at build time
  (`scripts/copy-monaco.mjs`, run on `postinstall` / `prebuild`),
  so the editor mounts with no external network — no CDN — and its
  language workers load from the same origin
  (`src/lib/monacoLoader.ts`). A Live progress bar shows the
  current step, characters typed / total, ETA at the current speed
  and the queued steps (normal workspace only, never code-only).
  A command palette (Ctrl/Cmd+K), file search (Ctrl/Cmd+P) and a
  shortcuts cheat sheet (?) cover start/pause/stop, speed,
  code-only and file switching; the TopBar shows “Saved HH:MM”
  (and “Saving…”) in both headers while a session runs; and a
  session summary (files done, tasks done, time coding, characters
  typed) appears when a session completes or is stopped. Production
  now warns loudly when `AUTH_SECRET` is still the built-in dev
  value: the server logs a warning on boot and the admin dashboard
  shows a banner until a real secret is set.
- No desktop exe was built in this change — see the Desktop / exe
  note above for what that follow-up needs.
