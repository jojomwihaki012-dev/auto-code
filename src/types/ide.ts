// Shared IDE types owned by the workspace integrator (page.tsx).
// Component-specific prop types stay in their own component files;
// this file only holds the small cross-cutting shapes the page owns.
import type { FileNode } from "@/types/agent";

/** One open editor tab. `language` is a display hint; the Monaco
 *  language id comes from the model registry / FileNode. */
export interface OpenTab {
  path: string;
  language?: string;
}

/** Flat file entry for the quick switcher / search results. */
export interface FlatFile {
  path: string;
  language?: string;
  content?: string;
}

export type { FileNode };
