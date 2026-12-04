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
                    localFolderSync, rateLimit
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
