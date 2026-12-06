import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getSessionUser, checkUserAccess } from "@/lib/db";
import { workspaceRoot } from "@/lib/paths";

const WORKSPACE_ROOT = path.join(workspaceRoot(), "default");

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
    const { filePath, content } = (await req.json()) as {
      filePath?: string;
      content?: string;
    };

    if (!filePath || typeof content !== "string") {
      return NextResponse.json(
        { error: "filePath and content are required." },
        { status: 400 }
      );
    }

    const safeRel = path
      .normalize(filePath)
      .replace(/^(\.\.(\/|\\|$))+/, "");
    const fullPath = path.join(WORKSPACE_ROOT, safeRel);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, "utf-8");

    return NextResponse.json({
      ok: true,
      filePath: safeRel,
      bytes: Buffer.byteLength(content, "utf-8"),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to write file" },
      { status: 500 }
    );
  }
}
