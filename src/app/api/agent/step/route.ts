import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const WORKSPACE_ROOT = path.join(process.cwd(), ".codebona-workspace", "default");

interface StepRequestBody {
  projectDescription: string;
  filePaths: string[];
  completedTasks: string[];
  remainingTasks: string[];
  cycleCount: number;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Live AI agent requires OPENAI_API_KEY configured on the server.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as StepRequestBody;
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

    const systemPrompt = `You are CodeBona AI, an autonomous software engineering agent.
You work on a project step-by-step. Given the project description, existing files, completed tasks, and remaining tasks, decide the SINGLE next concrete coding step.
Respond ONLY with valid JSON matching this schema:
{
  "action": "create" | "edit" | "command",
  "taskTitle": "short description of this step",
  "filePath": "relative/path/to/file.tsx (required for create/edit)",
  "language": "typescript" | "css" | "json" | "markdown" | "html",
  "content": "full file content (required for create/edit)",
  "command": "permitted command like 'ls' or 'node -v' (required for command)",
  "previewHtml": "optional complete standalone HTML document to preview the app",
  "nextTasks": ["optional list of 1-3 upcoming task titles"]
}`;

    const userPrompt = `Project Description: ${body.projectDescription}
Cycle: ${body.cycleCount}
Existing Files: ${body.filePaths.join(", ") || "none"}
Completed Tasks: ${body.completedTasks.join(", ") || "none"}
Remaining Tasks: ${body.remainingTasks.join(", ") || "none"}

Produce the next autonomous coding step.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        { error: `AI provider error (${response.status}): ${errText}` },
        { status: 502 }
      );
    }

    const data = await response.json();
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      return NextResponse.json(
        { error: "AI provider returned an empty response." },
        { status: 502 }
      );
    }

    const step = JSON.parse(rawContent);

    // Persist file to .codebona-workspace/default if create/edit
    if (
      (step.action === "create" || step.action === "edit") &&
      step.filePath &&
      typeof step.content === "string"
    ) {
      const safeRel = path
        .normalize(step.filePath)
        .replace(/^(\.\.(\/|\\|$))+/, "");
      const fullPath = path.join(WORKSPACE_ROOT, safeRel);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, step.content, "utf-8");
      step.filePath = safeRel;
    }

    return NextResponse.json({ step });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Agent step failed" },
      { status: 500 }
    );
  }
}
