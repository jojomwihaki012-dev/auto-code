This directory is populated by `node scripts/package-desktop.mjs`
before `cargo tauri build`: it copies the Next.js standalone server
(.next/standalone/) here so the desktop app can bundle and run it
as its local sidecar server. Do not commit the copied files — they
are git-ignored. This README keeps the directory (and the
`resources/next-app/**/*` glob in tauri.conf.json) valid in a fresh
checkout.
