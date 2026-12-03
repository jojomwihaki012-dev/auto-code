import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, checkUserAccess } from "@/lib/db";
import {
  getUserProjectDir,
  syncFilesToSandbox,
  detectProjectFramework,
} from "@/lib/sandbox";
import { FileNode } from "@/types/agent";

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
    const { files } = (await req.json()) as { files?: FileNode[] };
    const projectDir = getUserProjectDir(user.id);
    const syncedFiles = Array.isArray(files)
      ? await syncFilesToSandbox(projectDir, files)
      : [];
    const detected = await detectProjectFramework(projectDir);

    return NextResponse.json({
      ok: true,
      framework: detected.framework,
      entryPoint: detected.entryPoint,
      syncedCount: syncedFiles.length,
      stage: "Testing",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Autonomous check failed" },
      { status: 500 }
    );
  }
}
