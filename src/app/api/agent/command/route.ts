import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";
import { getSessionUser, checkUserAccess } from "@/lib/db";
import { workspaceRoot } from "@/lib/paths";

const execAsync = promisify(exec);
const WORKSPACE_ROOT = path.join(workspaceRoot(), "default");

const PERMITTED_PREFIXES = [
  "ls",
  "pwd",
  "node -v",
  "npm -v",
  "npm test",
  "npm run build",
  "npx tsc --noEmit",
];

function isPermittedCommand(cmd: string): boolean {
  const trimmed = cmd.trim();
  return PERMITTED_PREFIXES.some(
    (prefix) => trimmed === prefix || trimmed.startsWith(`${prefix} `)
  );
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const access = checkUserAccess(user);
  if (!access.hasAccess) {
    return NextResponse.json(
      { error: "Active trial or subscription required.", accessStatus: access.status },
      { status: 403 }
    );
  }

  try {
    const { command } = (await req.json()) as { command?: string };
    if (!command || typeof command !== "string") {
      return NextResponse.json(
        { error: "Command is required." },
        { status: 400 }
      );
    }

    if (!isPermittedCommand(command)) {
      return NextResponse.json(
        {
          error: `Command "${command}" is not in the permitted allowlist (${PERMITTED_PREFIXES.join(", ")}).`,
        },
        { status: 403 }
      );
    }

    await fs.mkdir(WORKSPACE_ROOT, { recursive: true });

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: WORKSPACE_ROOT,
        timeout: 15000,
        maxBuffer: 1024 * 512,
      });
      return NextResponse.json({
        exitCode: 0,
        stdout: stdout || "",
        stderr: stderr || "",
      });
    } catch (execErr: unknown) {
      const err = execErr as {
        code?: number;
        stdout?: string;
        stderr?: string;
        message?: string;
      };
      return NextResponse.json({
        exitCode: err.code ?? 1,
        stdout: err.stdout ?? "",
        stderr: err.stderr ?? err.message ?? "Command failed",
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 500 }
    );
  }
}
