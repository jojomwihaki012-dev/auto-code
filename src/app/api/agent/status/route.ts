import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

export async function GET() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  let libraryAvailable = false;
  try {
    const libPath = path.join(process.cwd(), "codebona-library-agent.json");
    const raw = await fs.readFile(libPath, "utf-8");
    const parsed = JSON.parse(raw);
    libraryAvailable =
      Array.isArray(parsed.recipes) && parsed.recipes.length > 0;
  } catch {
    libraryAvailable = false;
  }

  return NextResponse.json({
    liveAvailable: hasGemini,
    libraryAvailable,
    provider: hasGemini ? "gemini" : libraryAvailable ? "library" : null,
    reason: hasGemini
      ? undefined
      : libraryAvailable
      ? "Running in Library Agent mode using codebona-library-agent.json (no API key required)."
      : "No server-side Gemini API key or local library found.",
  });
}
