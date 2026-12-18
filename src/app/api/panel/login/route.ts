import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  createAdminSession,
  expectedAdminPassword,
  passwordMatches,
} from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginHits = new Map<string, { count: number; resetAt: number }>();
const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX_HITS = 8;

function loginRateLimit(ip: string): boolean {
  const now = Date.now();
  const row = loginHits.get(ip);
  if (!row || row.resetAt < now) {
    loginHits.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return true;
  }
  if (row.count >= LOGIN_MAX_HITS) return false;
  row.count += 1;
  return true;
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (!loginRateLimit(ip)) {
      return NextResponse.json(
        {
          ok: false,
          message: "Demasiados intentos. Espera un minuto e inténtalo de nuevo.",
        },
        { status: 429 },
      );
    }

    if (!expectedAdminPassword()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Falta configurar ADMIN_PASSWORD en App Secrets para el panel.",
        },
        { status: 503 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      password?: string;
    } | null;
    const password = String(body?.password || "");
    if (!passwordMatches(password)) {
      return NextResponse.json(
        { ok: false, message: "Contraseña incorrecta." },
        { status: 401 },
      );
    }

    const token = await createAdminSession();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 14 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json(
      { ok: false, message: "No se pudo iniciar sesión en el panel." },
      { status: 500 },
    );
  }
}
