import libraryData from "../../codebona-library-agent.json";

export interface LibraryRecipeStep {
  id: string;
  title: string;
  filePath: string;
  language: string;
  content: string;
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
