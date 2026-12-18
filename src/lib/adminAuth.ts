import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

export const ADMIN_COOKIE = "cy_admin_session";
const SESSION_DAYS = 14;

/** Published apps need ADMIN_PASSWORD; local/dev falls back for convenience. */
export function expectedAdminPassword(): string | null {
  const fromEnv = process.env.ADMIN_PASSWORD?.trim();
  if (fromEnv) return fromEnv;
  if (!(process.env.CURSOR_APP_ID?.trim() ?? "")) return "credito-ya";
  return null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function createAdminSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    `insert into admin_sessions (token, expires_at) values ($1, $2)
     on conflict (token) do update set expires_at = excluded.expires_at`,
    [tokenHash, expires.toISOString()],
  );
  return token;
}

export async function destroyAdminSession(token: string | undefined): Promise<void> {
  if (!token) return;
  try {
    await sql(`delete from admin_sessions where token = $1`, [
      hashToken(token),
    ]);
  } catch {
    // ignore
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  try {
    const rows = await sql<{ token: string }>(
      `select token from admin_sessions
       where token = $1 and expires_at > now()
       limit 1`,
      [hashToken(token)],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

export function passwordMatches(input: string): boolean {
  const expected = expectedAdminPassword();
  if (!expected) return false;
  return safeEqual(input, expected);
}
