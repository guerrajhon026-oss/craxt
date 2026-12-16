import { parseCopAmount } from "./money";

/** Money-like tokens across Colombian bank apps and OCR noise. */
const AMOUNT_CANDIDATE =
  /(?:\$|COP)?\s*\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,2})?|(?:\$|COP)?\s*\d{4,12}(?:[.,]\d{1,2})?/gi;

/**
 * Labels common in Nequi, Bancolombia, Davivienda, BBVA, Daviplata, Bogotá, etc.
 * Ordered roughly by reliability for "main account balance".
 */
const LABEL_PATTERNS: RegExp[] = [
  /total(?:\s+disponible|\s+en\s+cuenta)?[^\d$]{0,28}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
  /saldo(?:\s+(?:disponible|actual|total|en\s+cuenta|de\s+la\s+cuenta))?[^\d$]{0,40}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
  /(?:disponible(?:\s+en\s+cuenta)?|cuenta\s+de\s+ahorros|ahorros|tu\s+plata|available\s+balance|balance)[^\d$]{0,48}((?:\$|cop)?\s*[\d.\s,]{3,})/i,
];

function pickPreferredAmount(candidates: number[]): number {
  const sorted = [...candidates].sort((a, b) => b - a);
  // Prefer typical disbursement balances over OCR noise.
  const mid = sorted.find((n) => n >= 50_000 && n <= 50_000_000);
  if (mid != null) return mid;

  // If several values agree (±1%), take the consensus mode.
  for (const value of sorted) {
    const near = sorted.filter(
      (other) => Math.abs(other - value) / Math.max(other, value) <= 0.01,
    );
    if (near.length >= 2) return value;
  }

  return sorted[0];
}

/**
 * Extract the most plausible account-balance amount from OCR text
 * for any Colombian bank screenshot.
 */
export function extractBalanceFromText(text: string): {
  amount: number | null;
  source: "label" | "largest" | "none";
  rawText: string;
} {
  const normalized = text.replace(/\u00a0/g, " ");
  const lower = normalized.toLowerCase();

  for (const pattern of LABEL_PATTERNS) {
    const labelMatch = lower.match(pattern);
    if (labelMatch?.[1]) {
      const parsed = parseCopAmount(labelMatch[1]);
      if (parsed !== null && parsed >= 1_000 && parsed <= 500_000_000) {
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

  return {
    amount: pickPreferredAmount(candidates),
    source: "largest",
    rawText: normalized,
  };
}
