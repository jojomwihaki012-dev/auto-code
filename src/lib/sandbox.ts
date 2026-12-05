import fs from "fs/promises";
import path from "path";
import { FileNode } from "@/types/agent";
import { workspaceRoot } from "@/lib/paths";

export function getUserProjectDir(userId: string): string {
  return path.join(workspaceRoot(), "users", userId, "project");
}

export async function syncFilesToSandbox(
  projectDir: string,
  nodes: FileNode[]
): Promise<string[]> {
  const written: string[] = [];

  async function walk(list: FileNode[]) {
    for (const node of list) {
      if (node.type === "folder" && node.children) {
        await walk(node.children);
      } else if (node.type === "file" && typeof node.content === "string") {
        const safeRel = path
          .normalize(node.path)
          .replace(/^(\.\.(\/|\\|$))+/, "");
        const fullPath = path.join(projectDir, safeRel);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, node.content, "utf-8");
        written.push(safeRel);
      }
    }
  }

  await fs.mkdir(projectDir, { recursive: true });
  await walk(nodes);
  return written;
}

export async function detectProjectFramework(projectDir: string): Promise<{
  framework: "nextjs" | "vite" | "node" | "static";
  entryPoint: string;
}> {
  try {
    const pkgRaw = await fs.readFile(
      path.join(projectDir, "package.json"),
      "utf-8"
    );
    const pkg = JSON.parse(pkgRaw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (deps.next) return { framework: "nextjs", entryPoint: "src/app/page.tsx" };
    if (deps.vite) return { framework: "vite", entryPoint: "src/main.tsx" };
    return { framework: "node", entryPoint: "package.json" };
  } catch {
    return { framework: "static", entryPoint: "index.html" };
  }
}
