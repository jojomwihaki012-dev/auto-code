/**
 * SHA256 checksums for the desktop release artefacts.
 *
 * Usage: node scripts/checksums.mjs
 *
 * Reads the bundles produced by `npx @tauri-apps/cli build` under
 * `src-tauri/target/release/bundle/` (.deb, .rpm, .AppImage, .dmg,
 * .msi, .exe) and writes a `SHA256SUMS.txt` next to them, plus
 * prints every checksum to stdout. Publish the checksums file
 * alongside the release assets so anyone can verify a download
 * with:  sha256sum -c SHA256SUMS.txt
 *
 * This runs *after* the Tauri build, so it is a separate step from
 * `scripts/package-desktop.mjs` (which runs *before* it, to build
 * the Next.js server). The release workflow calls it automatically;
 * locally, run it right after `npx @tauri-apps/cli build`.
 */
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundleDir = path.join(root, "src-tauri", "target", "release", "bundle");

const EXTENSIONS = new Set([
  ".deb",
  ".rpm",
  ".AppImage",
  ".dmg",
  ".app",
  ".msi",
  ".exe",
  ".zip",
  ".sig",
]);

async function sha256(file) {
  const hash = createHash("sha256");
  await new Promise((resolve, reject) => {
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", resolve)
      .on("error", reject);
  });
  return hash.digest("hex");
}

async function collect(dir, out) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // AppDir staging folders and the .app bundle are directories,
      // not artefacts — skip them (their contents are inside the
      // .AppImage / .dmg that we do checksum). The `tools/`
      // directory holds linuxdeploy's own helper AppImages, which
      // are build tools, not release artefacts.
      if (
        entry.name.endsWith(".AppDir") ||
        entry.name.endsWith(".app") ||
        entry.name === "tools"
      )
        continue;
      await collect(full, out);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
}

const files = [];
await collect(bundleDir, files);
files.sort();

if (files.length === 0) {
  console.error(
    `[checksums] no release artefacts found under ${bundleDir} — run \`npx @tauri-apps/cli build\` first.`
  );
  process.exit(1);
}

const lines = [];
for (const file of files) {
  const sum = await sha256(file);
  const rel = path.relative(bundleDir, file);
  lines.push(`${sum}  ${rel}`);
  console.log(`${sum}  ${rel}`);
}

const outPath = path.join(bundleDir, "SHA256SUMS.txt");
await writeFile(outPath, lines.join("\n") + "\n");
console.log(`[checksums] wrote ${outPath} (${files.length} files)`);
