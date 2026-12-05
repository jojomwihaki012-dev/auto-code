import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getSessionUser } from "@/lib/db";
import { listLibraryRecipes } from "@/lib/libraryAgent";
import { workspaceRoot } from "@/lib/paths";

/**
 * Persistent task record — which library coding tasks the agent has
 * already done, so it never picks a task twice in a cycle.
 *
 * Stored per user (server-side, survives reloads) at
 * `.codebona-workspace/users/<userId>/tasks.json`, seeded from the
 * library recipes in `codebona-library-agent.json`:
 *   GET  -> { completedIds, cycle, tasks: [{id, title, filePath, done}], total }
 *   POST { taskId }        -> marks one task done (idempotent)
 *   POST { action: "reset" } -> new cycle: clears completed, cycle + 1
 */

interface TaskFile {
  completedIds: string[];
  cycle: number;
}

function getUserTasksFile(userId: string) {
  return path.join(
    workspaceRoot(),
    "users",
    userId,
    "tasks.json"
  );
}

async function readTasks(userId: string): Promise<TaskFile> {
  try {
    const raw = await fs.readFile(getUserTasksFile(userId), "utf-8");
    const parsed = JSON.parse(raw) as Partial<TaskFile>;
    return {
      completedIds: Array.isArray(parsed.completedIds)
        ? parsed.completedIds.filter((x) => typeof x === "string")
        : [],
      cycle:
        typeof parsed.cycle === "number" && parsed.cycle >= 1
          ? parsed.cycle
          : 1,
    };
  } catch {
    return { completedIds: [], cycle: 1 };
  }
}

async function writeTasks(userId: string, data: TaskFile) {
  const file = getUserTasksFile(userId);
  await fs.mkdir(path.dirname(file), { recursive: true });
  // Atomic write (see the workspace route): a concurrent GET must
  // never see a half-written tasks file.
  const tmpFile = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpFile, file);
}

function withTaskList(data: TaskFile) {
  const recipes = listLibraryRecipes();
  return {
    completedIds: data.completedIds,
    cycle: data.cycle,
    total: recipes.length,
    tasks: recipes.map((r) => ({
      ...r,
      done: data.completedIds.includes(r.id),
    })),
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await readTasks(user.id);
  return NextResponse.json(withTaskList(data));
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      taskId?: unknown;
      action?: unknown;
    };
    const current = await readTasks(user.id);

    if (body.action === "reset") {
      const next: TaskFile = { completedIds: [], cycle: current.cycle + 1 };
      await writeTasks(user.id, next);
      return NextResponse.json(withTaskList(next));
    }

    if (typeof body.taskId === "string" && body.taskId.length > 0) {
      const completedIds = current.completedIds.includes(body.taskId)
        ? current.completedIds
        : [...current.completedIds, body.taskId];
      const next: TaskFile = { completedIds, cycle: current.cycle };
      await writeTasks(user.id, next);
      return NextResponse.json(withTaskList(next));
    }

    return NextResponse.json(
      { error: "Provide taskId or { action: \"reset\" }" },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Save failed" },
      { status: 500 }
    );
  }
}
