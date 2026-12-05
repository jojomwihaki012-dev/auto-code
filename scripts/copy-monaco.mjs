// Copy the self-hosted Monaco editor assets into public/ so the
// editor loads from the same origin as the app — no CDN, no external
// network needed at runtime. Run automatically on postinstall and
// before every build (see package.json scripts). The copied files
// are git-ignored (see .gitignore: /public/monaco) — they are a build
// artefact, not source, and are regenerated from node_modules.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "monaco-editor", "min", "vs");
const dest = join(root, "public", "monaco", "vs");
const force = process.argv.includes("--force");

if (!existsSync(src)) {
  console.error(
    "[copy-monaco] node_modules/monaco-editor/min/vs not found — run `npm install` first."
  );
  process.exit(1);
}

if (existsSync(join(dest, "loader.js")) && !force) {
  console.log("[copy-monaco] public/monaco/vs already present, skipping.");
  process.exit(0);
}

mkdirSync(join(root, "public", "monaco"), { recursive: true });
if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });
console.log("[copy-monaco] Copied Monaco assets to public/monaco/vs.");
