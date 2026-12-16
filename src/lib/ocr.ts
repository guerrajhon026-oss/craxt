import path from "path";
import { createWorker } from "tesseract.js";
import sharp from "sharp";
import { parseCopAmount } from "./money";

const AMOUNT_CANDIDATE =
  /(?:\$|COP)?\s*\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d{4,9}/gi;

/**
 * Extract the most plausible account-balance amount from OCR text.
 * Prefers values near labels like saldo / disponible / balance.
 */
export function extractBalanceFromText(text: string): {
  amount: number | null;
  source: "label" | "largest" | "none";
  rawText: string;
} {
  const normalized = text.replace(/\u00a0/g, " ");
  const lower = normalized.toLowerCase();

  const labelMatch = lower.match(
    /(?:saldo(?:\s+(?:disponible|actual|en\s+cuenta))?|disponible|available\s+balance|balance|cuenta)[^\d$]{0,48}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
  );

  if (labelMatch?.[1]) {
    const parsed = parseCopAmount(labelMatch[1]);
    if (parsed !== null && parsed >= 1_000) {
      return { amount: parsed, source: "label", rawText: normalized };
    }
  }

  const candidates: number[] = [];
  const matches = normalized.match(AMOUNT_CANDIDATE) ?? [];
  for (const match of matches) {
    const parsed = parseCopAmount(match);
    if (parsed !== null && parsed >= 1_000 && parsed <= 500_000_000) {
      candidates.push(parsed);
    }
  }

  if (candidates.length === 0) {
    return { amount: null, source: "none", rawText: normalized };
  }

  const sorted = [...candidates].sort((a, b) => b - a);
  const preferred =
    sorted.find((n) => n >= 50_000 && n <= 50_000_000) ?? sorted[0];

  return { amount: preferred, source: "largest", rawText: normalized };
}

async function preprocessForOcr(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .rotate()
    .grayscale()
    .normalize()
    .resize({
      width: 1400,
      height: 1400,
      fit: "inside",
      withoutEnlargement: false,
    })
    .sharpen()
    .png()
    .toBuffer();
}

export async function readBalanceFromImage(
  buffer: Buffer,
): Promise<{
  amount: number | null;
  source: "label" | "largest" | "none";
  ocrConfidence: number;
  rawText: string;
  engine: "tesseract" | "mock";
  error?: string;
}> {
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    const processed = await preprocessForOcr(buffer);
    const langPath = path.join(process.cwd(), "tessdata");

    worker = await createWorker("eng", 1, {
      langPath,
      cachePath: "/tmp/tesseract-cache",
      gzip: false,
      logger: () => undefined,
    });

    const result = await worker.recognize(processed);
    const extracted = extractBalanceFromText(result.data.text || "");
    return {
      ...extracted,
      ocrConfidence: result.data.confidence ?? 0,
      engine: "tesseract",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "ocr_failed";
    return {
      amount: null,
      source: "none",
      ocrConfidence: 0,
      rawText: "",
      engine: "mock",
      error: message,
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore terminate errors
      }
    }
  }
}
