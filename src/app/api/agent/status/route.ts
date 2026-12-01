import { NextResponse } from "next/server";

export async function GET() {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  const liveAvailable = hasOpenAI || hasAnthropic;

  return NextResponse.json({
    liveAvailable,
    provider: hasOpenAI ? "openai" : hasAnthropic ? "anthropic" : null,
    reason: liveAvailable
      ? undefined
      : "No server-side AI API key found. Set OPENAI_API_KEY in your environment to enable the live AI coding agent.",
  });
}
