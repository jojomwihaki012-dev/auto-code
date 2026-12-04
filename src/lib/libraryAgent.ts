import libraryData from "../../codebona-library-agent.json";

export interface LibraryRecipeStep {
  id: string;
  title: string;
  filePath: string;
  language: string;
  content: string;
}

export interface AutoSelectedTask {
  id: string;
  title: string;
  filePath: string;
  taskDescription: string;
}

const USED_TASKS_KEY = "codebona_used_tasks";

export function pickNextLibraryTask(): AutoSelectedTask {
  const recipes = libraryData.recipes;
  let usedIds: string[] = [];

  if (typeof window !== "undefined") {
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

  let available = pool.filter((r) => !usedIds.includes(r.id));
  if (available.length === 0) {
    usedIds = [];
    available = pool;
  }

  const chosen = available[Math.floor(Math.random() * available.length)];
  if (!chosen) {
    // Defensive fallback if the library ever ships with no usable recipes.
    return {
      id: "readme-documentation",
      title: "Project README",
      filePath: "README.md",
      taskDescription:
        "Write a clear README.md for this project with setup, usage, and features.",
    };
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        USED_TASKS_KEY,
        JSON.stringify([...usedIds, chosen.id])
      );
    } catch {
      // Ignore storage errors
    }
  }

  const primaryKeyword = chosen.keywords[0] ?? chosen.title.toLowerCase();
  return {
    id: chosen.id,
    title: chosen.title,
    filePath: chosen.filePath,
    taskDescription: `Build and implement ${chosen.title} (${primaryKeyword}) in ${chosen.filePath} with clean structure, responsive styling, and full functionality.`,
  };
}

export function findLibrarySteps(taskDescription: string): LibraryRecipeStep[] {
  const query = taskDescription.trim().toLowerCase();
  if (!query) return [];

  const shortTitle =
    taskDescription.trim().length > 48
      ? taskDescription.trim().slice(0, 45) + "..."
      : taskDescription.trim();

  const templates = libraryData.templates as Record<string, string>;

  const matched = libraryData.recipes.filter((recipe) =>
    recipe.keywords.some((kw) => query.includes(kw.toLowerCase()))
  );

  return matched.map((recipe) => {
    const rawContent =
      (recipe as { content?: string }).content ??
      templates[(recipe as { template?: string }).template ?? ""] ??
      "";

    const filledContent = rawContent
      .replace(/\{\{PROJECT_TITLE\}\}/g, shortTitle)
      .replace(/\{\{TASK_DESCRIPTION\}\}/g, taskDescription.trim());

    return {
      id: recipe.id,
      title: recipe.title,
      filePath: recipe.filePath,
      language: recipe.language,
      content: filledContent,
    };
  });
}
