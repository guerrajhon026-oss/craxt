import { NextResponse } from "next/server";
import { parseCopAmount } from "@/lib/money";
import { readBalanceFromImage } from "@/lib/serverOcr";
import { evaluateVerification } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** OCR can take a while on cold start. */
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const hits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
/** OCR is expensive — keep this low. */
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

function asOptionalString(value: FormDataEntryValue | null): string | undefined {
  const text = String(value || "").trim();
  return text || undefined;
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

    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Envía la captura del saldo como imagen (formulario multipart).",
        },
        { status: 400 },
      );
    }

    const form = await request.formData();
    // Ignore any client-supplied OCR fields (read / ocrText / ocrConfidence).
    const bank = asOptionalString(form.get("bank"));
    const name = asOptionalString(form.get("name"));
    const lastName = asOptionalString(form.get("lastName"));
    const phone = asOptionalString(form.get("phone"));
    const documentId = asOptionalString(form.get("documentId"));
    const email = asOptionalString(form.get("email"));

    if (!bank) {
      return NextResponse.json(
        { ok: false, message: "Selecciona tu banco." },
        { status: 400 },
      );
    }

    const declared = parseCopAmount(String(form.get("declared") ?? ""));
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

    const fileEntry = form.get("screenshot") ?? form.get("file");
    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "Sube una captura del saldo (JPG/PNG). Luego, si hace falta, corrige el saldo.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "La imagen es demasiado pesada (máx. 8 MB). Sube una captura más liviana.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    const mime = (fileEntry.type || "").toLowerCase();
    if (mime && !ALLOWED_TYPES.has(mime)) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message: "Usa una captura JPG, PNG o WEBP de tu app bancaria.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const ocr = await readBalanceFromImage(buffer);

    const amount = parseCopAmount(String(form.get("amount") ?? "")) ?? undefined;
    const total = parseCopAmount(String(form.get("total") ?? "")) ?? undefined;
    const daysParsed = Number.parseInt(String(form.get("days") ?? ""), 10);
    const days = Number.isFinite(daysParsed) ? daysParsed : undefined;

    const outcome = evaluateVerification({
      bank,
      declared,
      read: ocr.amount,
      ocrText: ocr.rawText,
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
        engine: "server-tesseract",
        confidence: ocr.confidence,
        source: ocr.source,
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
