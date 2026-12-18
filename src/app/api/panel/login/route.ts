import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  createAdminSession,
  expectedAdminPassword,
  passwordMatches,
} from "@/lib/adminAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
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
