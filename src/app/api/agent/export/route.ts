import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { getSessionUser } from "@/lib/db";
import { FileNode } from "@/types/agent";
import { workspaceRoot } from "@/lib/paths";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stateFile = path.join(
    workspaceRoot(),
    "users",
    user.id,
    ".codebona-state.json"
  );

  const zip = new JSZip();

  try {
    const raw = await fs.readFile(stateFile, "utf-8");
    const parsed = JSON.parse(raw) as { files?: FileNode[] };

    const addNodes = (nodes: FileNode[]) => {
      for (const node of nodes) {
        if (node.type === "folder" && node.children) {
          addNodes(node.children);
        } else if (node.type === "file" && typeof node.content === "string") {
          zip.file(node.path, node.content);
        }
      }
    };

    if (Array.isArray(parsed.files)) {
      addNodes(parsed.files);
    }
  } catch {
    zip.file(
      "README.md",
      "# CodeBona AI Project\n\nNo saved files found yet.\n"
    );
  }

  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="codebona-project.zip"',
    },
  });
}
