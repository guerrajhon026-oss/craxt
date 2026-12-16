import { parseCopAmount } from "./money";

/** Money-like tokens including Nequi `$ 100,000,00` and CO `$ 100.000,00`. */
const AMOUNT_CANDIDATE =
  /(?:\$|COP)?\s*\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,2})?|\d{4,12}/gi;

/**
 * Extract the most plausible account-balance amount from OCR text.
 * Prefers values near labels like Total / Disponible / Cuenta de ahorros.
 */
export function extractBalanceFromText(text: string): {
  amount: number | null;
  source: "label" | "largest" | "none";
  rawText: string;
} {
  const normalized = text.replace(/\u00a0/g, " ");
  const lower = normalized.toLowerCase();

  const labelPatterns = [
    /total[^\d$]{0,24}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
    /(?:cuenta\s+de\s+ahorros|disponible|saldo(?:\s+(?:disponible|actual|en\s+cuenta))?|available\s+balance|balance)[^\d$]{0,48}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
  ];

  for (const pattern of labelPatterns) {
    const labelMatch = lower.match(pattern);
    if (labelMatch?.[1]) {
      const parsed = parseCopAmount(labelMatch[1]);
      if (parsed !== null && parsed >= 1_000) {
        return { amount: parsed, source: "label", rawText: normalized };
      }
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

  // Prefer consensus / mid-range balances (avoid OCR noise).
  const sorted = [...candidates].sort((a, b) => b - a);
  const preferred =
    sorted.find((n) => n >= 50_000 && n <= 50_000_000) ?? sorted[0];

  return { amount: preferred, source: "largest", rawText: normalized };
}
