import { NextResponse } from "next/server";
import { parseCopAmount } from "@/lib/money";
import { readBalanceFromImage } from "@/lib/ocr";
import { evaluateVerification } from "@/lib/verify";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function POST(request: Request) {
  try {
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
    const file = form.get("capture");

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

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "Sube una captura del saldo. Si ya la subiste, inténtalo de nuevo o corrige el saldo.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "La captura es inválida o demasiado pesada (máx. 6 MB). Sube otra o corrige el saldo.",
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    const type = (file.type || "").toLowerCase();
    if (!type || !ALLOWED_TYPES.has(type)) {
      return NextResponse.json(
        {
          ok: false,
          status: "unreadable",
          message:
            "Formato no soportado. Usa JPG o PNG de tu captura, o corrige el saldo.",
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

    const buffer = Buffer.from(await file.arrayBuffer());
    const ocr = await readBalanceFromImage(buffer);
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
