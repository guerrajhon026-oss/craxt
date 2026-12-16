import { NextResponse } from "next/server";
import { parseCopAmount } from "@/lib/money";
import { evaluateVerification } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Light throttle: this route no longer runs OCR, only business rules.
const hits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_HITS = 30;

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

type Payload = {
  bank?: string;
  declared?: string | number;
  read?: string | number | null;
  name?: string;
  lastName?: string;
  phone?: string;
  documentId?: string;
  email?: string;
  amount?: string | number;
  days?: string | number;
  total?: string | number;
  ocrSource?: string;
  ocrConfidence?: number;
  ocrText?: string;
};

async function readPayload(request: Request): Promise<Payload> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await request.json()) as Payload;
  }

  const form = await request.formData();
  return {
    bank: String(form.get("bank") || ""),
    declared: String(form.get("declared") || ""),
    read: String(form.get("read") || ""),
    name: String(form.get("name") || ""),
    lastName: String(form.get("lastName") || ""),
    phone: String(form.get("phone") || ""),
    documentId: String(form.get("documentId") || ""),
    email: String(form.get("email") || ""),
    amount: String(form.get("amount") || ""),
    days: String(form.get("days") || ""),
    total: String(form.get("total") || ""),
    ocrSource: String(form.get("ocrSource") || ""),
    ocrConfidence: Number(form.get("ocrConfidence") || 0),
    ocrText: String(form.get("ocrText") || ""),
  };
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

    const payload = await readPayload(request);
    const bank = String(payload.bank || "").trim();
    const name = String(payload.name || "").trim() || undefined;
    const lastName = String(payload.lastName || "").trim() || undefined;
    const phone = String(payload.phone || "").trim() || undefined;
    const documentId = String(payload.documentId || "").trim() || undefined;
    const email = String(payload.email || "").trim() || undefined;

    if (!bank) {
      return NextResponse.json(
        { ok: false, message: "Selecciona tu banco." },
        { status: 400 },
      );
    }

    const declared = parseCopAmount(String(payload.declared ?? ""));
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

    const readRaw = payload.read;
    const read =
      readRaw === null || readRaw === undefined || readRaw === ""
        ? null
        : parseCopAmount(String(readRaw));

    // Client must run OCR and send the read amount. Empty/invalid → unreadable.
    if (readRaw !== null && readRaw !== undefined && readRaw !== "" && read === null) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "No pudimos interpretar el saldo leído de la captura. Por favor corrige el saldo o sube otra imagen.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    const amount = parseCopAmount(String(payload.amount ?? "")) ?? undefined;
    const total = parseCopAmount(String(payload.total ?? "")) ?? undefined;
    const daysParsed = Number.parseInt(String(payload.days ?? ""), 10);
    const days = Number.isFinite(daysParsed) ? daysParsed : undefined;

    const ocrText = String(payload.ocrText || "").slice(0, 8000);

    const outcome = evaluateVerification({
      bank,
      declared,
      read,
      ocrText,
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
        engine: "client-tesseract",
        confidence: Number(payload.ocrConfidence) || 0,
        source: payload.ocrSource || "none",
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
