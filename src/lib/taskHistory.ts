/**
 * Task history — the persistent record of which library coding tasks
 * the agent has already done, so it never picks a task twice in a
 * cycle.
 *
 * Source of truth is server-side: `GET/POST /api/agent/tasks` stores
 * `{ completedIds, cycle }` per user under
 * `.codebona-workspace/users/<userId>/tasks.json`, so the record
 * survives reloads and browsers. localStorage
 * (`codebona:task-history-v1`) is only a fallback for signed-out /
 * demo use, and mirrors whatever the server last reported.
 */

import type { LibraryTaskRecord } from "./libraryAgent";
import { listLibraryRecipes } from "./libraryAgent";

export interface TaskHistory {
  completedIds: string[];
  cycle: number;
  tasks: LibraryTaskRecord[];
}

const FALLBACK_KEY = "codebona:task-history-v1";

function readFallback(): { completedIds: string[]; cycle: number } {
  if (typeof window === "undefined") return { completedIds: [], cycle: 1 };
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return { completedIds: [], cycle: 1 };
    const parsed = JSON.parse(raw) as {
      completedIds?: unknown;
      cycle?: unknown;
    };
    return {
      completedIds: Array.isArray(parsed.completedIds)
        ? (parsed.completedIds.filter((x) => typeof x === "string") as string[])
        : [],
      cycle: typeof parsed.cycle === "number" && parsed.cycle >= 1 ? parsed.cycle : 1,
    };
  } catch {
    return { completedIds: [], cycle: 1 };
  }
}

function writeFallback(completedIds: string[], cycle: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      FALLBACK_KEY,
      JSON.stringify({ completedIds, cycle })
    );
  } catch {
    // Storage unavailable: history just doesn't persist locally.
  }
}

/** Load the task history (server first, localStorage fallback). */
export async function loadTaskHistory(): Promise<TaskHistory> {
  try {
    const res = await fetch("/api/agent/tasks");
    if (res.ok) {
      const data = (await res.json()) as TaskHistory;
      writeFallback(data.completedIds ?? [], data.cycle ?? 1);
      return {
        completedIds: data.completedIds ?? [],
        cycle: data.cycle ?? 1,
        tasks: data.tasks ?? [],
      };
    }
  } catch {
    // Network/server error: fall through to localStorage.
  }
  const fb = readFallback();
  // Even signed out, the library list itself is known (seeded from
  // the recipes) — only the done flags come from localStorage.
  return {
    ...fb,
    tasks: listLibraryRecipes().map((r) => ({
      ...r,
      done: fb.completedIds.includes(r.id),
    })),
  };
}

/** Record one task as done (server first, localStorage fallback). */
export async function recordTaskCompleted(
  taskId: string
): Promise<{ completedIds: string[]; cycle: number }> {
  try {
    const res = await fetch("/api/agent/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        completedIds: string[];
        cycle: number;
      };
      writeFallback(data.completedIds, data.cycle);
      return data;
    }
  } catch {
    // Fall through to localStorage.
  }
  const fb = readFallback();
  const completedIds = fb.completedIds.includes(taskId)
    ? fb.completedIds
    : [...fb.completedIds, taskId];
  writeFallback(completedIds, fb.cycle);
  return { completedIds, cycle: fb.cycle };
}

/**
 * Start a new cycle: clears the completed list and bumps the cycle
 * counter, so tasks may be picked again — but only after all of them
 * have been done once.
 */
export async function resetTaskCycle(): Promise<{
  completedIds: string[];
  cycle: number;
}> {
  try {
    const res = await fetch("/api/agent/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        completedIds: string[];
        cycle: number;
      };
      writeFallback(data.completedIds, data.cycle);
      return data;
    }
  } catch {
    // Fall through to localStorage.
  }
  const fb = readFallback();
  writeFallback([], fb.cycle + 1);
  return { completedIds: [], cycle: fb.cycle + 1 };
}
