import { AgentTask, FileNode } from "@/types/agent";

export const INITIAL_FILES: FileNode[] = [
  {
    id: "folder-src",
    name: "src",
    path: "src",
    type: "folder",
    isOpen: true,
    children: [
      {
        id: "folder-components",
        name: "components",
        path: "src/components",
        type: "folder",
        isOpen: true,
        children: [
          {
            id: "file-app",
            name: "App.tsx",
            path: "src/components/App.tsx",
            type: "file",
            language: "typescript",
            content: `import React from "react";

export function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-white p-8">
      <h1 className="text-3xl font-bold tracking-tight">
        Project Workspace Ready
      </h1>
      <p className="mt-2 text-slate-400">
        Enter a coding task and press Start Coding to begin autonomous development.
      </p>
    </main>
  );
}
`,
          },
        ],
      },
      {
        id: "folder-styles",
        name: "styles",
        path: "src/styles",
        type: "folder",
        isOpen: false,
        children: [
          {
            id: "file-globals",
            name: "globals.css",
            path: "src/styles/globals.css",
            type: "file",
            language: "css",
            content: `@import "tailwindcss";

:root {
  --accent-purple: #8b5cf6;
  --accent-cyan: #06b6d4;
}
`,
          },
        ],
      },
    ],
  },
  {
    id: "file-package",
    name: "package.json",
    path: "package.json",
    type: "file",
    language: "json",
    content: `{
  "name": "codebona-generated-app",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "test": "vitest run"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  }
}
`,
  },
  {
    id: "file-readme",
    name: "README.md",
    path: "README.md",
    type: "file",
    language: "markdown",
    content: `# CodeBona AI Project

Autonomous coding workspace (DEMO MODE).
`,
  },
];

export interface DemoStep {
  id: string;
  taskTitle: string;
  action: "create" | "edit" | "command" | "test";
  filePath?: string;
  language?: string;
  code?: string;
  command?: string;
  commandOutput?: string[];
  previewHtml?: string;
  /** Library recipe this step came from, if any — used to record
      the task as done in the persistent task history. Demo-plan
      steps have no recipeId and are never recorded. */
  recipeId?: string;
}

export function buildDemoPlan(userTask: string): {
  tasks: AgentTask[];
  steps: DemoStep[];
} {
  const shortTask =
    userTask.trim().length > 60
      ? userTask.trim().slice(0, 57) + "..."
      : userTask.trim() || "Autonomous Web Application";

  const steps: DemoStep[] = [
    {
      id: "step-1",
      taskTitle: "Analyze requirements & scaffold architecture",
      action: "command",
      command: "npx create-codebona-app --template next-ts",
      commandOutput: [
        "Resolving dependencies...",
        "✓ TypeScript 5.x configured",
        "✓ Tailwind CSS initialized",
        `✓ Task queued: "${shortTask}"`,
      ],
    },
    {
      id: "step-2",
      taskTitle: "Design system tokens & dark theme styles",
      action: "edit",
      filePath: "src/styles/globals.css",
      language: "css",
      code: `@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --bg-obsidian: #07070b;
  --bg-charcoal: #11121a;
  --accent-purple: #8b5cf6;
  --accent-cyan: #06b6d4;
}

body {
  background-color: var(--bg-obsidian);
  color: #f4f4f5;
  font-family: Inter, system-ui, sans-serif;
}

.glass-panel {
  background: rgba(17, 18, 26, 0.8);
  border: 1px solid rgba(139, 92, 246, 0.2);
  backdrop-filter: blur(12px);
}
`,
    },
    {
      id: "step-3",
      taskTitle: "Build responsive Navigation & Header",
      action: "create",
      filePath: "src/components/Navbar.tsx",
      language: "typescript",
      code: `import React from "react";

interface NavbarProps {
  title: string;
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

export function Navbar({ title, activeTab, onSelectTab }: NavbarProps) {
  const tabs = ["Overview", "Analytics", "Deployments", "Settings"];

  return (
    <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-4 bg-[#0b0c12]">
      <div className="flex items-center gap-3">
        <span className="h-3 w-3 rounded-full bg-cyan-400 shadow-[0_0_12px_#06b6d4]" />
        <span className="font-semibold tracking-tight text-white">{title}</span>
      </div>
      <nav className="flex items-center gap-2">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => onSelectTab(tab)}
            className={\`px-3 py-1.5 rounded-lg text-sm transition \${
              activeTab === tab
                ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }\`}
          >
            {tab}
          </button>
        ))}
      </nav>
    </header>
  );
}
`,
      previewHtml: `<!DOCTYPE html>
<html>
<head>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #07070b; color: #f4f4f5; }
  header { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid #27272a; background: #0b0c12; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 14px; }
  .dot { width: 10px; height: 10px; border-radius: 999px; background: #06b6d4; box-shadow: 0 0 10px #06b6d4; }
  .nav { display: flex; gap: 8px; }
  .pill { padding: 5px 10px; border-radius: 6px; font-size: 12px; color: #a1a1aa; }
  .pill.active { background: rgba(139,92,246,0.2); color: #d8b4fe; border: 1px solid rgba(139,92,246,0.4); }
  main { padding: 28px 20px; }
  .card { background: #11121a; border: 1px solid #27272a; border-radius: 12px; padding: 20px; }
  h1 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0; color: #a1a1aa; font-size: 13px; }
</style>
</head>
<body>
  <header>
    <div class="brand"><span class="dot"></span>${shortTask}</div>
    <div class="nav">
      <span class="pill active">Overview</span>
      <span class="pill">Analytics</span>
      <span class="pill">Settings</span>
    </div>
  </header>
  <main>
    <div class="card">
      <h1>Scaffolding Application Shell...</h1>
      <p>Navbar component mounted. Building interactive dashboard modules next.</p>
    </div>
  </main>
</body>
</html>`,
    },
    {
      id: "step-4",
      taskTitle: "Implement core Dashboard & live metrics",
      action: "create",
      filePath: "src/components/Dashboard.tsx",
      language: "typescript",
      code: `import React from "react";

const METRICS = [
  { label: "Active Users", value: "12,480", delta: "+14.2%" },
  { label: "API Latency", value: "24 ms", delta: "-8.1%" },
  { label: "Success Rate", value: "99.98%", delta: "+0.04%" },
];

export function Dashboard() {
  return (
    <section className="grid grid-cols-1 md:grid-cols-3 gap-4 p-6">
      {METRICS.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-zinc-800 bg-[#11121a] p-5"
        >
          <p className="text-xs uppercase tracking-wider text-zinc-400">
            {item.label}
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white">{item.value}</span>
            <span className="text-xs font-medium text-cyan-400">
              {item.delta}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
`,
      previewHtml: `<!DOCTYPE html>
<html>
<head>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #07070b; color: #f4f4f5; }
  header { display: flex; justify-content: space-between; align-items: center; padding: 14px 20px; border-bottom: 1px solid #27272a; background: #0b0c12; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 14px; }
  .dot { width: 10px; height: 10px; border-radius: 999px; background: #06b6d4; box-shadow: 0 0 10px #06b6d4; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 20px; }
  .card { background: #11121a; border: 1px solid #27272a; border-radius: 12px; padding: 16px; }
  .label { font-size: 11px; text-transform: uppercase; color: #a1a1aa; letter-spacing: 0.05em; }
  .row { display: flex; justify-content: space-between; align-items: baseline; margin-top: 8px; }
  .val { font-size: 20px; font-weight: 700; color: #fff; }
  .delta { font-size: 12px; color: #22d3ee; font-weight: 600; }
  .chart { margin: 0 20px 20px; background: #11121a; border: 1px solid rgba(139,92,246,0.3); border-radius: 12px; padding: 18px; }
  .bars { display: flex; align-items: flex-end; gap: 8px; height: 70px; margin-top: 12px; }
  .bar { flex: 1; border-radius: 4px 4px 0 0; background: linear-gradient(180deg, #06b6d4, #8b5cf6); }
</style>
</head>
<body>
  <header>
    <div class="brand"><span class="dot"></span>${shortTask}</div>
    <span style="font-size:12px;color:#a78bfa;">Live Preview</span>
  </header>
  <div class="grid">
    <div class="card"><div class="label">Active Users</div><div class="row"><span class="val">12,480</span><span class="delta">+14.2%</span></div></div>
    <div class="card"><div class="label">API Latency</div><div class="row"><span class="val">24 ms</span><span class="delta">-8.1%</span></div></div>
    <div class="card"><div class="label">Success Rate</div><div class="row"><span class="val">99.98%</span><span class="delta">+0.04%</span></div></div>
  </div>
  <div class="chart">
    <div class="label">Throughput (req/sec)</div>
    <div class="bars">
      <div class="bar" style="height:40%"></div>
      <div class="bar" style="height:65%"></div>
      <div class="bar" style="height:52%"></div>
      <div class="bar" style="height:85%"></div>
      <div class="bar" style="height:72%"></div>
      <div class="bar" style="height:95%"></div>
      <div class="bar" style="height:88%"></div>
    </div>
  </div>
</body>
</html>`,
    },
    {
      id: "step-5",
      taskTitle: "Wire App.tsx with Navbar & Dashboard",
      action: "edit",
      filePath: "src/components/App.tsx",
      language: "typescript",
      code: `import React, { useState } from "react";
import { Navbar } from "./Navbar";
import { Dashboard } from "./Dashboard";

export function App() {
  const [activeTab, setActiveTab] = useState("Overview");

  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100">
      <Navbar
        title="${shortTask.replace(/"/g, '\\"')}"
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      />
      <main className="max-w-6xl mx-auto py-6">
        <Dashboard />
      </main>
    </div>
  );
}
`,
    },
    {
      id: "step-6",
      taskTitle: "Write automated component tests",
      action: "create",
      filePath: "tests/app.test.ts",
      language: "typescript",
      code: `import { describe, it, expect } from "vitest";

describe("Application Suite", () => {
  it("renders dashboard metrics", () => {
    const metricsCount = 3;
    expect(metricsCount).toBe(3);
  });

  it("handles tab navigation state", () => {
    const activeTab = "Overview";
    expect(activeTab).toEqual("Overview");
  });
});
`,
    },
    {
      id: "step-7",
      taskTitle: "Run build & test verification",
      action: "test",
      command: "npm run build && npm test",
      commandOutput: [
        "> next build",
        "✓ Compiled successfully in 1.8s",
        "> vitest run",
        "✓ tests/app.test.ts (2 tests) 14ms",
        "All checks passed. Continuing optimization pass...",
      ],
    },
  ];

  const tasks: AgentTask[] = steps.map((s) => ({
    id: s.id,
    title: s.taskTitle,
    status: "pending",
    filePath: s.filePath,
  }));

  return { tasks, steps };
}

/**
 * Helper to insert or update a file inside a FileNode tree by path.
 */
export function upsertFileInTree(
  tree: FileNode[],
  filePath: string,
  content: string,
  language = "typescript"
): FileNode[] {
  const parts = filePath.split("/").filter(Boolean);

  function insert(nodes: FileNode[], depth: number): FileNode[] {
    const name = parts[depth];
    const currentPath = parts.slice(0, depth + 1).join("/");
    const isLeaf = depth === parts.length - 1;

    const existingIndex = nodes.findIndex((n) => n.name === name);

    if (isLeaf) {
      if (existingIndex >= 0) {
        return nodes.map((n, idx) => {
          if (idx !== existingIndex) return n;
          // Bump the content revision only when the content actually
          // changed: the save guard uses it to tell a newer version
          // from a stale snapshot of the same file.
          const changed = n.content !== content;
          return {
            ...n,
            content,
            language,
            rev: changed ? (n.rev ?? 0) + 1 : n.rev,
          };
        });
      }
      return [
        ...nodes,
        {
          id: `file-${currentPath}`,
          name,
          path: currentPath,
          type: "file",
          language,
          content,
          rev: 1,
        },
      ];
    }

    // Folder
    if (existingIndex >= 0) {
      const folder = nodes[existingIndex];
      return nodes.map((n, idx) =>
        idx === existingIndex
          ? {
              ...n,
              isOpen: true,
              children: insert(folder.children ?? [], depth + 1),
            }
          : n
      );
    }

    return [
      ...nodes,
      {
        id: `folder-${currentPath}`,
        name,
        path: currentPath,
        type: "folder",
        isOpen: true,
        children: insert([], depth + 1),
      },
    ];
  }

  return insert(tree, 0);
}

export function findFileByPath(
  tree: FileNode[],
  filePath: string
): FileNode | null {
  for (const node of tree) {
    if (node.type === "file" && node.path === filePath) return node;
    if (node.type === "folder" && node.children) {
      const found = findFileByPath(node.children, filePath);
      if (found) return found;
    }
  }
  return null;
}

/** Flat map of file path -> file node for a tree (folders excluded). */
function flattenFiles(tree: FileNode[]): Map<string, FileNode> {
  const out = new Map<string, FileNode>();
  const walk = (nodes: FileNode[]) => {
    for (const n of nodes) {
      if (n.type === "file") out.set(n.path, n);
      else if (n.children) walk(n.children);
    }
  };
  walk(tree);
  return out;
}

/**
 * Save guard: merge a files tree about to be POSTed (`incoming`)
 * against the last tree successfully saved (`lastSaved`), so a save
 * carrying an older version of a file never overwrites the newer
 * one already on the server.
 *
 * Why this exists: several saves are built from snapshots that can
 * lag the live state by a tick — `flushSaveSoon` fires in the same
 * tick as the `setFiles` that triggered it (the snapshot ref only
 * updates after the render), and the file-completion trailing saves
 * are built from `sessionSnapshotRef`. Either can post a tree whose
 * version of a file predates a manual edit that was already saved.
 * Before this guard, the last POST won unconditionally, so a stale
 * snapshot silently reverted a saved manual edit to its initial
 * content (observed in the VS Code smoke test: a README edit
 * confirmed in the server state, then reverted after a session
 * started from the template).
 *
 * Rules (per file, by `rev` — missing rev counts as 0):
 * - Both trees have the path: keep the higher rev; on a tie the
 *   incoming version wins (same generation, at least as new).
 * - Path only in `incoming`: keep it (new file).
 * - Path only in `lastSaved`: drop it — the incoming tree is the
 *   live state, so a missing path is a deletion, and resurrecting
 *   it would make deletes never persist.
 * Folders merge recursively; folder nodes themselves carry no
 * content, so they are never "older".
 */
export function mergeFilesForSave(
  incoming: FileNode[],
  lastSaved: FileNode[]
): FileNode[] {
  if (lastSaved.length === 0) return incoming;
  const savedByPath = flattenFiles(lastSaved);
  if (savedByPath.size === 0) return incoming;

  const mergeNodes = (nodes: FileNode[]): FileNode[] =>
    nodes.map((n) => {
      if (n.type === "file") {
        const saved = savedByPath.get(n.path);
        if (saved && (saved.rev ?? 0) > (n.rev ?? 0)) return saved;
        return n;
      }
      return {
        ...n,
        children: n.children ? mergeNodes(n.children) : n.children,
      };
    });
  return mergeNodes(incoming);
}
