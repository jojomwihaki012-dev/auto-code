import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { checkUserAccess, getSessionUser } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";
import { workspaceRoot } from "@/lib/paths";

/**
 * Coding activity keep-alive heartbeat.
 *
 * POST { status, task?, filePath? } — records the signed-in user's
 * last activity (cheap: one tiny JSON file, no file contents) and
 * returns whether the session is still alive. It also checks the
 * user's access: if the trial / subscription has ended or the
 * account is suspended, it answers alive:false instead of
 * pretending the session can go on — keep-alive must never bypass
 * access expiry. Rate-limited per user (30/min; the client pings
 * every 30s, so normal use is ~2/min).
 *
 * GET — returns the last recorded activity without updating it, so
 * the client can show "last heartbeat Xs ago" and decide whether a
 * previous session is still alive.
 *
 * Stored per user at `.codebona-workspace/users/<userId>/keep-alive.json`.
 */

interface KeepAliveFile {
  userId: string;
  lastActivityAt: string;
  sessionStatus: string;
  task: string | null;
  filePath: string | null;
}

function getKeepAliveFile(userId: string) {
  return path.join(
    workspaceRoot(),
    "users",
    userId,
    "keep-alive.json"
  );
}

async function readKeepAlive(userId: string): Promise<KeepAliveFile | null> {
  try {
    const raw = await fs.readFile(getKeepAliveFile(userId), "utf-8");
    return JSON.parse(raw) as KeepAliveFile;
  } catch {
    return null;
  }
}

async function writeKeepAlive(data: KeepAliveFile) {
  const file = getKeepAliveFile(data.userId);
  await fs.mkdir(path.dirname(file), { recursive: true });
  // Atomic write: a concurrent GET must never see a half-written file.
  const tmpFile = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpFile, file);
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const access = checkUserAccess(user);
  const data = await readKeepAlive(user.id);
  const lastActivityAt = data?.lastActivityAt ?? null;
  const alive =
    access.hasAccess &&
    lastActivityAt !== null &&
    Date.now() - new Date(lastActivityAt).getTime() < 120_000;
  return NextResponse.json({
    alive,
    lastActivityAt,
    accessStatus: access.status,
    sessionStatus: data?.sessionStatus ?? null,
    task: data?.task ?? null,
    filePath: data?.filePath ?? null,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`keep-alive:${user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many heartbeats. Slow down and try again." },
      { status: 429 }
    );
  }

  const access = checkUserAccess(user);
  if (!access.hasAccess) {
    // Do not record activity for an account that can no longer
    // code, and say so plainly — keep-alive never extends access.
    return NextResponse.json({
      alive: false,
      accessStatus: access.status,
      lastActivityAt: (await readKeepAlive(user.id))?.lastActivityAt ?? null,
    });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      status?: unknown;
      task?: unknown;
      filePath?: unknown;
    };
    const lastActivityAt = new Date().toISOString();
    await writeKeepAlive({
      userId: user.id,
      lastActivityAt,
      sessionStatus:
        typeof body.status === "string" ? body.status : "working",
      task: typeof body.task === "string" ? body.task : null,
      filePath: typeof body.filePath === "string" ? body.filePath : null,
    });
    return NextResponse.json({
      alive: true,
      lastActivityAt,
      accessStatus: access.status,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Heartbeat failed" },
      { status: 500 }
    );
  }
}
