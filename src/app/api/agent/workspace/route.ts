import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { getSessionUser } from "@/lib/db";

function getUserStateFile(userId: string) {
  return path.join(
    process.cwd(),
    ".codebona-workspace",
    "users",
    userId,
    ".codebona-state.json"
  );
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const raw = await fs.readFile(getUserStateFile(user.id), "utf-8");
    const data = JSON.parse(raw);
    return NextResponse.json({ exists: true, state: data });
  } catch {
    return NextResponse.json({ exists: false, state: null });
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const stateFile = getUserStateFile(user.id);
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    const savedAt = new Date().toISOString();
    await fs.writeFile(
      stateFile,
      JSON.stringify({ ...body, userId: user.id, savedAt }, null, 2),
      "utf-8"
    );
    return NextResponse.json({ ok: true, savedAt });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Save failed" },
      { status: 500 }
    );
  }
}
