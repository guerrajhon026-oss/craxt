import { NextResponse } from "next/server";
import { parseCopAmount } from "@/lib/money";
import { readBalanceFromImage } from "@/lib/ocr";
import { readUploadBuffer } from "@/lib/upload";
import { evaluateVerification } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Simple per-IP throttle to reduce OCR abuse on the public route.
const hits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_HITS = 8;

function rateLimit(ip: string): boolean {
  const now = Date.now();
  const row = hits.get(ip);
  if (!row || row.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (row.count >= MAX_HITS) return false;
  row.count += 1;
  return true;
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (!rateLimit(ip)) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "Demasiados intentos. Espera un minuto e inténtalo de nuevo, o corrige el saldo.",
          declared: null,
          read: null,
        },
        { status: 429 },
      );
    }

    const form = await request.formData();
    const bank = String(form.get("bank") || "").trim();
    const name = String(form.get("name") || "").trim() || undefined;
    const lastName = String(form.get("lastName") || "").trim() || undefined;
    const phone = String(form.get("phone") || "").trim() || undefined;
    const documentId =
      String(form.get("documentId") || "").trim() || undefined;
    const email = String(form.get("email") || "").trim() || undefined;
    const amountRaw = String(form.get("amount") || "");
    const daysRaw = String(form.get("days") || "");
    const totalRaw = String(form.get("total") || "");
    const declaredRaw = String(form.get("declared") || "");

    if (!bank) {
      return NextResponse.json(
        { ok: false, message: "Selecciona tu banco." },
        { status: 400 },
      );
    }

    const declared = parseCopAmount(declaredRaw);
    if (declared === null) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "No reconocimos el saldo declarado. Por favor corrige el saldo.",
          declared: null,
          read: null,
        },
        { status: 400 },
      );
    }

    const upload = await readUploadBuffer(form.get("capture"));
    if (!upload.ok) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message: upload.message,
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    const amount = parseCopAmount(amountRaw) ?? undefined;
    const total = parseCopAmount(totalRaw) ?? undefined;
    const daysParsed = Number.parseInt(daysRaw, 10);
    const days = Number.isFinite(daysParsed) ? daysParsed : undefined;

    const ocr = await readBalanceFromImage(upload.buffer);
    const outcome = evaluateVerification({
      bank,
      declared,
      read: ocr.amount,
      name,
      lastName,
      phone,
      documentId,
      email,
      amount,
      days,
      total,
    });

    return NextResponse.json({
      ...outcome,
      ocr: {
        engine: ocr.engine,
        confidence: ocr.ocrConfidence,
        source: ocr.source,
        // Help debug production failures without leaking image bytes.
        failed: ocr.engine === "mock",
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "unreadable",
        message:
          "No pudimos verificar la captura. Por favor corrige el saldo o intenta con otra imagen.",
        declared: null,
        read: null,
      },
      { status: 500 },
    );
  }
}
