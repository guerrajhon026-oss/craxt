import { NextResponse } from "next/server";
import {
  assessImageBuffer,
  authenticityMessage,
} from "@/lib/imageAuthenticity";
import { BodyTooLargeError, readBodyWithLimit } from "@/lib/limitedBody";
import { isAllowedImageMime, sniffImageKind } from "@/lib/imageSniff";
import { parseCopAmount } from "@/lib/money";
import { OcrBusyError, readBalanceFromImage } from "@/lib/serverOcr";
import { evaluateVerification } from "@/lib/verify";
import { logVerification } from "@/lib/verifyLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Allow cold-start OCR; still bounded per request. */
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB — enough for a phone screenshot
const MAX_CONTENT_LENGTH = MAX_UPLOAD_BYTES + 256 * 1024; // form overhead

const hits = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
/** OCR is expensive — keep per-IP low. */
const MAX_HITS = 2;

/** Global OCR starts per minute on this instance (beyond per-IP). */
const globalHits = { count: 0, resetAt: 0 };
const GLOBAL_MAX_HITS = 12;

function rateLimit(ip: string): boolean {
  const now = Date.now();
  if (!globalHits.resetAt || globalHits.resetAt < now) {
    globalHits.count = 0;
    globalHits.resetAt = now + WINDOW_MS;
  }
  if (globalHits.count >= GLOBAL_MAX_HITS) return false;

  const row = hits.get(ip);
  if (!row || row.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    globalHits.count += 1;
    return true;
  }
  if (row.count >= MAX_HITS) return false;
  row.count += 1;
  globalHits.count += 1;
  return true;
}

function asOptionalString(value: FormDataEntryValue | null): string | undefined {
  const text = String(value || "").trim();
  return text || undefined;
}

function unreadable(
  message: string,
  declared: number | null = null,
  status = 400,
) {
  return NextResponse.json(
    {
      ok: false,
      status: "unreadable",
      message,
      declared,
      read: null,
    },
    { status },
  );
}

export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (!rateLimit(ip)) {
      await logVerification({
        ok: false,
        status: "rate_limited",
        message: "Demasiados intentos",
      });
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

    // Fast reject when Content-Length is present and too large.
    const contentLength = Number.parseInt(
      request.headers.get("content-length") || "",
      10,
    );
    if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
      return unreadable(
        "La imagen es demasiado pesada (máx. 2 MB). Sube una captura más liviana.",
      );
    }

    // Always stream with a hard byte cap (covers missing/chunked Content-Length).
    let bodyBytes: Uint8Array;
    try {
      bodyBytes = await readBodyWithLimit(request, MAX_CONTENT_LENGTH);
    } catch (err) {
      if (err instanceof BodyTooLargeError) {
        return unreadable(
          "La imagen es demasiado pesada (máx. 2 MB). Sube una captura más liviana.",
        );
      }
      throw err;
    }

    const form = await new Request("http://local/verify", {
      method: "POST",
      headers: { "content-type": contentType },
      body: bodyBytes as BodyInit,
    }).formData();

    const bank = asOptionalString(form.get("bank"));
    const name = asOptionalString(form.get("name"));
    const lastName = asOptionalString(form.get("lastName"));
    const phone = asOptionalString(form.get("phone"));
    const documentId = asOptionalString(form.get("documentId"));
    const email = asOptionalString(form.get("email"));
    const amount = parseCopAmount(String(form.get("amount") ?? "")) ?? undefined;
    const total = parseCopAmount(String(form.get("total") ?? "")) ?? undefined;
    const daysParsed = Number.parseInt(String(form.get("days") ?? ""), 10);
    const days = Number.isFinite(daysParsed) ? daysParsed : undefined;

    if (!bank) {
      return NextResponse.json(
        { ok: false, message: "Selecciona tu banco." },
        { status: 400 },
      );
    }

    const declared = parseCopAmount(String(form.get("declared") ?? ""));
    if (declared === null) {
      return unreadable(
        "No reconocimos el saldo declarado. Por favor corrige el saldo.",
      );
    }

    const applicantLog = {
      bank,
      firstName: name,
      lastName,
      phone,
      documentId,
      email,
      amount: amount ?? null,
      days: days ?? null,
      total: total ?? null,
      declared,
    };

    const fileEntry = form.get("screenshot") ?? form.get("file");
    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      return unreadable(
        "Sube una captura del saldo (JPG/PNG). Luego, si hace falta, corrige el saldo.",
        declared,
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return unreadable(
        "La imagen es demasiado pesada (máx. 2 MB). Sube una captura más liviana.",
        declared,
      );
    }

    const mime = (fileEntry.type || "").trim().toLowerCase();
    // Never skip type checks when MIME is empty — sniff bytes instead.
    if (mime && !isAllowedImageMime(mime)) {
      return unreadable(
        "Usa una captura JPG, PNG o WEBP de tu app bancaria.",
        declared,
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return unreadable(
        "La imagen es demasiado pesada (máx. 2 MB). Sube una captura más liviana.",
        declared,
      );
    }

    const kind = sniffImageKind(buffer);
    if (!kind) {
      return unreadable(
        "Usa una captura JPG, PNG o WEBP de tu app bancaria.",
        declared,
      );
    }

    // Reject editor exports / camera re-shots before spending OCR budget.
    const bufferAuth = assessImageBuffer(buffer);
    if (!bufferAuth.ok) {
      const message = authenticityMessage(bufferAuth.reason);
      await logVerification({
        ...applicantLog,
        ok: false,
        status: "not_authentic",
        message,
      });
      return NextResponse.json(
        {
          ok: false,
          status: "not_authentic",
          message,
          declared,
          read: null,
        },
        { status: 400 },
      );
    }

    let ocr;
    try {
      ocr = await readBalanceFromImage(buffer);
    } catch (err) {
      if (err instanceof OcrBusyError) {
        return NextResponse.json(
          {
            ok: false,
            status: "unreadable",
            message:
              "Hay mucha demanda ahora. Espera unos segundos e inténtalo de nuevo.",
            declared,
            read: null,
          },
          { status: 503 },
        );
      }
      const timedOut =
        err instanceof Error && err.message === "OCR_TIMEOUT";
      return unreadable(
        timedOut
          ? "La verificación tardó demasiado. Sube una captura más clara o inténtalo de nuevo."
          : "No pudimos verificar la captura. Por favor corrige el saldo o intenta con otra imagen.",
        declared,
        timedOut ? 408 : 500,
      );
    }

    const outcome = evaluateVerification({
      bank,
      declared,
      read: ocr.amount,
      ocrText: ocr.rawText,
      name,
      lastName,
      documentId,
      phone,
      email,
      amount,
      days,
      total,
    });

    await logVerification({
      ...applicantLog,
      ok: outcome.ok,
      status: outcome.status,
      declared: outcome.declared,
      readAmount: outcome.read,
      message: outcome.message,
      refCode: outcome.refCode ?? null,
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
    await logVerification({
      ok: false,
      status: "unreadable",
      message: "error interno de verificación",
    });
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
