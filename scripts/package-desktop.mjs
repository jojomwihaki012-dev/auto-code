/**
 * Package the desktop shell (Tauri) — step 1 of 2.
 *
 * Usage:  node scripts/package-desktop.mjs
 *
 * 1. Builds the Next.js app (`npm run build`), which also produces
 *    the standalone server at `.next/standalone/server.js`.
 * 2. Copies that standalone output into
 *    `src-tauri/resources/next-app/`, which `tauri.conf.json`
 *    bundles as a resource.
 * 3. Prints the next step: `npx @tauri-apps/cli build` (or
 *    `cargo tauri build` if the CLI is installed), which builds
 *    the unsigned local installer for this OS.
 *
 * The packaged app then starts its own local server from
 * `next-app/server.js` (see src-tauri/src/server.rs) with
 * CODEBONA_DATA_DIR set to the Tauri app-data directory, so no
 * user data is written into the git repo checkout.
 *
 * This script never signs or notarises anything — see
 * desktop/README.md for what distribution signing still needs.
 */
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");
const target = path.join(root, "src-tauri", "resources", "next-app");

// The webpack builder, not Turbopack: this VM's 6 GB cell cannot
// hold a cold Turbopack build of this app (it is OOM-killed every
// time), while the webpack build fits. Turbopack stays the default
// for `npm run build` (dev / CI on bigger machines); this script
// is the memory-constrained packaging path. The app itself is
// identical either way — the PostCSS config (postcss.config.mjs)
// makes Tailwind v4 work under webpack.
console.log("[package-desktop] building the Next.js app (webpack)…");
execSync("npx next build --webpack", { cwd: root, stdio: "inherit" });
// `postbuild` (copy-static) only runs under `npm run build`, so
// run it explicitly: the standalone server 404s its JS/CSS
// chunks without `.next/static`.
execSync("node scripts/copy-static.mjs", { cwd: root, stdio: "inherit" });

if (!existsSync(path.join(standalone, "server.js"))) {
  console.error(
    "[package-desktop] .next/standalone/server.js not found after the build — is `output: \"standalone\"` set in next.config.ts?"
  );
  process.exit(1);
}

console.log(`[package-desktop] copying standalone output to ${target}…`);
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(standalone, target, { recursive: true });

// Prune what the file tracer pulled in but the server must never
// ship: `data/` holds the local account database (password hashes
// — bundling it would leak them into every installer),
// `.codebona-workspace/` is per-user runtime data (the desktop
// app keeps it in the Tauri app-data dir via CODEBONA_DATA_DIR),
// `src-tauri/` is build artefacts, and `vscode-extension/` is not
// served by the app. Keep only what the server needs at runtime:
// server.js, package.json, .next/, node_modules/,
// codebona-library-agent.json (read from the server's cwd).
for (const junk of ["data", ".codebona-workspace", "src-tauri", "vscode-extension"]) {
  await rm(path.join(target, junk), { recursive: true, force: true });
}

// The standalone node_modules include sharp's musl builds
// (@img/sharp-*-linuxmusl-x64) alongside the glibc ones. The
// server runs on glibc Linux and never loads the musl variants,
// and linuxdeploy aborts the AppImage build on them (it cannot
// resolve libc.musl-x86_64.so.1). Drop them from the package.
for (const musl of [
  "node_modules/@img/sharp-libvips-linuxmusl-x64",
  "node_modules/@img/sharp-linuxmusl-x64",
]) {
  await rm(path.join(target, musl), { recursive: true, force: true });
}

// Turbopack's standalone output does not copy `public/` — without
// it the server 404s self-hosted Monaco (/monaco/vs/loader.js)
// and the service worker. Copy it in from the checkout.
await cp(path.join(root, "public"), path.join(target, "public"), {
  recursive: true,
});

// The `rm` at the top also wiped the two tracked placeholders that
// keep this directory valid in a fresh checkout. Recreate them so a
// local packaging run never shows up as a deletion in git status —
// and so the `resources/next-app/**/*` glob always has something
// to match. (These are the placeholders that were missing from
// PR #10; the script now heals them itself.)
await writeFile(path.join(target, ".gitkeep"), "");
await writeFile(
  path.join(target, "README.txt"),
  `This directory is populated by \`node scripts/package-desktop.mjs\`
before \`cargo tauri build\`: it copies the Next.js standalone server
(.next/standalone/) here so the desktop app can bundle and run it
as its local sidecar server. Do not commit the copied files — they
are git-ignored. This README keeps the directory (and the
\`resources/next-app/**/*\` glob in tauri.conf.json) valid in a fresh
checkout.
`
);

console.log("[package-desktop] done. Next steps:");
console.log("  npx @tauri-apps/cli build        # unsigned local installer for this OS");
console.log("  node scripts/checksums.mjs       # SHA256SUMS.txt for the bundles, after the build");
console.log("See desktop/DISTRIBUTION.md for signing / notarisation / releases.");
