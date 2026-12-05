// Self-hosted Monaco loader configuration.
//
// @monaco-editor/react loads Monaco from a CDN by default. This
// module points its loader at the copy of monaco-editor that
// scripts/copy-monaco.mjs places in public/monaco/vs, so the editor
// mounts from the same origin as the app — offline, behind a
// firewall, or anywhere the CDN is blocked. Call
// configureMonacoLoader() (or just import this module) before any
// <Editor> mounts; it is idempotent.
"use client";

import { loader } from "@monaco-editor/react";

let configured = false;

export function configureMonacoLoader(): void {
  if (configured) return;
  configured = true;
  loader.config({ paths: { vs: "/monaco/vs" } });
  if (typeof window !== "undefined") {
    // Workers: by default Monaco creates language workers from a
    // blob: URL, and the worker then cannot resolve the absolute-
    // path fetches it uses to load its language modules
    // (fetch("/monaco/vs/language/typescript/tsWorker.js") from a
    // blob: URL has no origin to resolve against), so the
    // TypeScript / CSS language services silently die with console
    // errors while the editor itself still types. Point the worker
    // factory at the real workerMain.js URL instead, so the worker
    // runs from the app origin and its module fetches resolve.
    const g = window as unknown as {
      MonacoEnvironment?: {
        getWorkerUrl?: (moduleId: string, label: string) => string;
      };
    };
    g.MonacoEnvironment = {
      ...(g.MonacoEnvironment ?? {}),
      getWorkerUrl: () =>
        new URL(
          "/monaco/vs/base/worker/workerMain.js",
          window.location.origin
        ).href,
    };
  }
}
