import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { cookies } from "next/headers";
import { dataDir } from "@/lib/paths";

const DB_DIR = dataDir();
const DB_FILE = path.join(DB_DIR, "codebona-db.json");
const SESSION_COOKIE = "codebona_session";

export interface DbUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "user" | "admin";
  trialStartedAt: string | null;
  trialExpiresAt: string | null;
  subscriptionStatus: "none" | "trial" | "active" | "expired" | "suspended";
  subscriptionExpiresAt: string | null;
  createdAt: string;
}

export interface DbPayment {
  id: string;
  userId: string;
  userEmail: string;
  reference: string;
  amountKes: number;
  phoneNumber: string;
  method: "daraja_stk" | "manual_mpesa";
  mpesaReceipt: string | null;
  checkoutRequestId: string | null;
  status: "pending" | "completed" | "failed";
  createdAt: string;
  verifiedAt: string | null;
}

export interface DbSettings {
  monthlyPriceKes: number;
  paybillOrTill: string;
  accountName: string;
}

export interface DatabaseSchema {
  users: DbUser[];
  payments: DbPayment[];
  settings: DbSettings;
}

const DEFAULT_DB: DatabaseSchema = {
  users: [],
  payments: [],
  settings: {
    monthlyPriceKes: 1500,
    paybillOrTill: process.env.MPESA_SHORTCODE || "174379",
    accountName: "CodeBona AI",
  },
};

export async function readDb(): Promise<DatabaseSchema> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: parsed.users ?? [],
      payments: parsed.payments ?? [],
      settings: { ...DEFAULT_DB.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

export async function writeDb(db: DatabaseSchema): Promise<void> {
  await fs.mkdir(DB_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function getSecret(): string {
  return process.env.AUTH_SECRET || "codebona-dev-secret-change-in-production";
}

/**
 * True when no real AUTH_SECRET is configured and the built-in dev
 * value is in use. Session cookies signed with the dev secret are
 * forgeable by anyone who has read the public source, so production
 * must set a real secret. Local dev is unaffected — this only
 * reports the state; it never blocks sign-in.
 */
export const AUTH_SECRET_IS_DEFAULT = !process.env.AUTH_SECRET;

if (
  AUTH_SECRET_IS_DEFAULT &&
  process.env.NODE_ENV === "production"
) {
  console.warn(
    "[auth] AUTH_SECRET is not set — sessions are signed with the built-in dev secret. Set a real AUTH_SECRET in production."
  );
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<DbUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const parsed = verifySessionToken(token);
  if (!parsed?.uid) return null;
  const db = await readDb();
  return db.users.find((u) => u.id === parsed.uid) ?? null;
}

export function checkUserAccess(user: DbUser): {
  hasAccess: boolean;
  status: "admin" | "active" | "trial" | "expired" | "suspended" | "none";
} {
  if (user.role === "admin") {
    return { hasAccess: true, status: "admin" };
  }
  if (user.subscriptionStatus === "suspended") {
    return { hasAccess: false, status: "suspended" };
  }
  const now = Date.now();
  if (
    user.subscriptionStatus === "active" &&
    user.subscriptionExpiresAt &&
    new Date(user.subscriptionExpiresAt).getTime() > now
  ) {
    return { hasAccess: true, status: "active" };
  }
  if (
    user.trialExpiresAt &&
    new Date(user.trialExpiresAt).getTime() > now
  ) {
    return { hasAccess: true, status: "trial" };
  }
  if (user.trialStartedAt || user.subscriptionStatus === "active") {
    return { hasAccess: false, status: "expired" };
  }
  return { hasAccess: false, status: "none" };
}

export { SESSION_COOKIE };
