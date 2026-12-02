import { NextResponse } from "next/server";

export async function GET() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  return NextResponse.json({
    liveAvailable: hasGemini,
    provider: hasGemini ? "gemini" : null,
    reason: hasGemini
      ? undefined
      : "No server-side Gemini API key found. Set GEMINI_API_KEY in your environment to enable the live AI coding agent.",
  });
}
