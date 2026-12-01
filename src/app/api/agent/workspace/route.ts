import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const WORKSPACE_ROOT = path.join(process.cwd(), ".codebona-workspace", "default");
const STATE_FILE = path.join(WORKSPACE_ROOT, ".codebona-state.json");

export async function GET() {
  try {
    const raw = await fs.readFile(STATE_FILE, "utf-8");
    const data = JSON.parse(raw);
    return NextResponse.json({ exists: true, state: data });
  } catch {
    return NextResponse.json({ exists: false, state: null });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    await fs.mkdir(WORKSPACE_ROOT, { recursive: true });
    await fs.writeFile(
      STATE_FILE,
      JSON.stringify(
        {
          ...body,
          savedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      "utf-8"
    );
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Save failed" },
      { status: 500 }
    );
  }
}
