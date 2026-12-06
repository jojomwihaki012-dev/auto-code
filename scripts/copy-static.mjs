/**
 * Copy `.next/static` into the standalone output — run as a
 * `postbuild` step (see package.json).
 *
 * Turbopack's standalone output (Next 16) does not copy
 * `.next/static` into `.next/standalone/.next/static`, so the
 * standalone server 404s every JS/CSS chunk and the app renders
 * unstyled. Copying it here fixes both the desktop sidecar
 * (which runs `.next/standalone/server.js`) and the packaged
 * resources (scripts/package-desktop.mjs copies the standalone
 * output after the build).
 */
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, ".next", "static");
const to = path.join(root, ".next", "standalone", ".next", "static");

if (!existsSync(from)) {
  console.error("[copy-static] .next/static not found — was the build run?");
  process.exit(1);
}
await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true });
console.log("[copy-static] .next/static → .next/standalone/.next/static");
