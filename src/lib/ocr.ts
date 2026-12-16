import Tesseract from "tesseract.js";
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
    /(?:saldo(?:\s+(?:disponible|actual|en\s+cuenta))?|disponible|available\s+balance|balance)[^\d$]{0,40}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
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

  // Prefer mid-range balances over tiny or huge OCR noise
  const sorted = [...candidates].sort((a, b) => b - a);
  const preferred =
    sorted.find((n) => n >= 50_000 && n <= 50_000_000) ?? sorted[0];

  return { amount: preferred, source: "largest", rawText: normalized };
}

export async function readBalanceFromImage(
  buffer: Buffer,
): Promise<{
  amount: number | null;
  source: "label" | "largest" | "none";
  ocrConfidence: number;
  rawText: string;
  engine: "tesseract" | "mock";
}> {
  try {
    const result = await Tesseract.recognize(buffer, "spa+eng", {
      logger: () => undefined,
    });
    const extracted = extractBalanceFromText(result.data.text || "");
    return {
      ...extracted,
      ocrConfidence: result.data.confidence ?? 0,
      engine: "tesseract",
    };
  } catch {
    // Labeled mock path: if OCR runtime fails, do not invent a balance.
    return {
      amount: null,
      source: "none",
      ocrConfidence: 0,
      rawText: "",
      engine: "mock",
    };
  }
}
