import libraryData from "../../codebona-library-agent.json";
import type { CodingLength, TypingSpeed } from "@/types/agent";
import { estimateFileSeconds } from "@/lib/timeEstimates";

export interface LibraryRecipeStep {
  id: string;
  /** The recipe this step belongs to. Extra files (Full mode) share
   *  the primary file's recipeId, so the task is only marked done
   *  once every file for that recipe is complete. */
  recipeId: string;
  title: string;
  filePath: string;
  language: string;
  content: string;
}

/** One supporting file typed after the primary file in Full mode. */
export interface LibraryExtraFile {
  filePath: string;
  language: string;
  content: string;
}

interface RecipeShape {
  id: string;
  title: string;
  filePath: string;
  language: string;
  keywords: string[];
  template?: string;
  content?: string;
  /** Full expanded file used for Long / Full coding length. */
  longContent?: string;
  /** Supporting files typed after the primary file in Full mode. */
  extraFiles?: LibraryExtraFile[];
}

/**
 * True when `stepIndex` is the last step in `steps` for `recipeId` —
 * i.e. there is no later step for the same recipe. The task record
 * must only mark a recipe done at that point: in Full mode a task
 * has several steps (primary file + supporting files), and marking
 * it done after the first file would let the agent pick it again
 * while its remaining files were never typed.
 */
export function isLastStepForRecipeId(
  steps: { recipeId?: string }[],
  stepIndex: number,
  recipeId: string | undefined
): boolean {
  if (!recipeId) return true;
  return !steps
    .slice(stepIndex + 1)
    .some((s) => s.recipeId === recipeId);
}

export interface AutoSelectedTask {
  id: string;
  title: string;
  filePath: string;
  taskDescription: string;
}

export interface LibraryTaskRecord {
  id: string;
  title: string;
  filePath: string;
  done: boolean;
}

/** All library recipes, seeded from codebona-library-agent.json. */
export function listLibraryRecipes(): {
  id: string;
  title: string;
  filePath: string;
}[] {
  return libraryData.recipes.map((r) => ({
    id: r.id,
    title: r.title,
    filePath: r.filePath,
  }));
}

const USED_TASKS_KEY = "codebona_used_tasks";

/**
 * Pick the next library task the agent has not done yet.
 *
 * `completedIds` is the source of truth and comes from the
 * server-side task record (`/api/agent/tasks`); when it is not
 * passed, the legacy localStorage list is used instead, so the
 * session-config modal keeps working standalone.
 *
 * Returns `null` when every task in the pool is done — the caller
 * starts a new cycle (clears the completed list, bumps the cycle
 * counter, says so clearly) and picks again, instead of silently
 * repeating a task.
 */
export function pickNextLibraryTask(
  completedIds?: string[]
): AutoSelectedTask | null {
  const recipes = libraryData.recipes;
  let usedIds: string[] = completedIds ?? [];

  if (completedIds === undefined && typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(USED_TASKS_KEY);
      if (raw) usedIds = JSON.parse(raw) as string[];
    } catch {
      usedIds = [];
    }
  }

  const codeRecipes = recipes.filter(
    (r) => r.id !== "readme-documentation" && r.id !== "accessibility-review"
  );
  const pool = codeRecipes.length > 0 ? codeRecipes : recipes;

  const available = pool.filter((r) => !usedIds.includes(r.id));
  if (available.length === 0) return null;

  const chosen = available[Math.floor(Math.random() * available.length)];
  if (!chosen) return null;

  const primaryKeyword = chosen.keywords[0] ?? chosen.title.toLowerCase();
  return {
    id: chosen.id,
    title: chosen.title,
    filePath: chosen.filePath,
    taskDescription: `Build and implement ${chosen.title} (${primaryKeyword}) in ${chosen.filePath} with clean structure, responsive styling, and full functionality.`,
  };
}

export function findLibrarySteps(
  taskDescription: string,
  length: CodingLength = "long"
): LibraryRecipeStep[] {
  const query = taskDescription.trim().toLowerCase();
  if (!query) return [];

  const shortTitle =
    taskDescription.trim().length > 48
      ? taskDescription.trim().slice(0, 45) + "..."
      : taskDescription.trim();

  const matched = (libraryData.recipes as RecipeShape[]).filter((recipe) =>
    recipe.keywords.some((kw) => query.includes(kw.toLowerCase()))
  );

  const fill = (raw: string) =>
    raw
      .replace(/\{\{PROJECT_TITLE\}\}/g, shortTitle)
      .replace(/\{\{TASK_DESCRIPTION\}\}/g, taskDescription.trim());

  const steps: LibraryRecipeStep[] = [];
  for (const recipe of matched) {
    // Placeholders are filled here; getRecipeSteps builds the same
    // steps unfilled, so the two stay in sync by construction.
    for (const step of getRecipeSteps(recipe.id, length)) {
      steps.push({ ...step, content: fill(step.content) });
    }
  }
  return steps;
}

/**
 * The steps for one recipe at a given length — primary file, plus
 * its supporting files in Full mode — with the raw (unfilled)
 * content. `findLibrarySteps` builds on this and fills the
 * placeholders; the estimates below use it directly. Lengths are
 * the raw lengths: filling adds at most a few dozen characters
 * (the project title), far below the rounding of any estimate.
 */
export function getRecipeSteps(
  recipeId: string,
  length: CodingLength = "long"
): LibraryRecipeStep[] {
  const templates = libraryData.templates as Record<string, string>;
  const recipe = (libraryData.recipes as RecipeShape[]).find(
    (r) => r.id === recipeId
  );
  if (!recipe) return [];
  // Short: the original short template / inline content.
  // Long (default) / Full: the expanded long file, falling back
  // to the short content for any recipe that has none.
  const shortContent =
    recipe.content ?? templates[recipe.template ?? ""] ?? "";
  const primary =
    length === "short" ? shortContent : recipe.longContent ?? shortContent;
  const steps: LibraryRecipeStep[] = [
    {
      id: recipe.id,
      recipeId: recipe.id,
      title: recipe.title,
      filePath: recipe.filePath,
      language: recipe.language,
      content: primary,
    },
  ];
  // Full project: type the supporting files after the primary
  // file, in order. They carry the same recipe id (via the step
  // id prefix) so the task is only marked done once they are all
  // complete — see isLastStepForRecipeId.
  if (length === "full") {
    (recipe.extraFiles ?? []).forEach((extra, i) => {
      steps.push({
        id: `${recipe.id}-extra-${i}`,
        recipeId: recipe.id,
        title: `${recipe.title} — ${extra.filePath}`,
        filePath: extra.filePath,
        language: extra.language,
        content: extra.content,
      });
    });
  }
  return steps;
}

/**
 * First recipe whose keywords appear in a task description — the
 * same matching `findLibrarySteps` uses. Null for free-text /
 * Live tasks, which have no library recipe and therefore no
 * per-file estimate.
 */
export function findRecipeForTask(
  taskDescription: string
): { id: string; title: string; filePath: string } | null {
  const query = taskDescription.trim().toLowerCase();
  if (!query) return null;
  const recipe = (libraryData.recipes as RecipeShape[]).find((r) =>
    r.keywords.some((kw) => query.includes(kw.toLowerCase()))
  );
  return recipe
    ? { id: recipe.id, title: recipe.title, filePath: recipe.filePath }
    : null;
}

export interface RecipeFileEstimate {
  filePath: string;
  chars: number;
  lines: number;
  /** Estimated seconds to type this file (see timeEstimates). */
  seconds: number;
}

export interface RecipeEstimate {
  recipeId: string;
  title: string;
  files: RecipeFileEstimate[];
  totalSeconds: number;
  totalChars: number;
  totalLines: number;
}

/**
 * Per-file and total time estimate for one recipe at a given
 * length and speed. Null when the recipe does not exist. Every
 * number here comes from the shared estimator in
 * src/lib/timeEstimates.ts, so it agrees with the live ETA.
 */
export function getRecipeEstimate(
  recipeId: string,
  length: CodingLength,
  speed: TypingSpeed,
  humanMode: boolean
): RecipeEstimate | null {
  const recipe = (libraryData.recipes as RecipeShape[]).find(
    (r) => r.id === recipeId
  );
  if (!recipe) return null;
  const files = getRecipeSteps(recipeId, length).map((step) => ({
    filePath: step.filePath,
    chars: step.content.length,
    lines: step.content.split("\n").length,
    seconds: estimateFileSeconds(step.content.length, speed, humanMode),
  }));
  return {
    recipeId,
    title: recipe.title,
    files,
    totalSeconds: files.reduce((t, f) => t + f.seconds, 0),
    totalChars: files.reduce((t, f) => t + f.chars, 0),
    totalLines: files.reduce((t, f) => t + f.lines, 0),
  };
}
