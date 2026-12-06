import path from "path";

/**
 * Where the app keeps its per-user runtime data.
 *
 * The web app defaults to the repo checkout (`.codebona-workspace/`
 * and `data/` under `process.cwd()`). The desktop app sets
 * `CODEBONA_DATA_DIR` to the Tauri app-data directory before it
 * starts the local Next.js server, so the desktop app keeps its
 * accounts and workspaces in the user's app-data folder instead of
 * writing into the git repo checkout. Nothing else changes: the
 * library file (`codebona-library-agent.json`) still comes from the
 * app directory, and the database format is identical.
 */
export function workspaceRoot(): string {
  const dir = process.env.CODEBONA_DATA_DIR;
  return dir
    ? path.join(dir, ".codebona-workspace")
    : path.join(process.cwd(), ".codebona-workspace");
}

export function dataDir(): string {
  const dir = process.env.CODEBONA_DATA_DIR;
  return dir ? path.join(dir, "data") : path.join(process.cwd(), "data");
}
