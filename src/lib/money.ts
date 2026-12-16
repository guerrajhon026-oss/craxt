export const MIN_BALANCE_COP = 50_000;
export const MATCH_TOLERANCE = 0.01; // ±1%
export const WHATSAPP_NUMBER = "573113008462";

/**
 * Parse Colombian bank money strings into integer COP (whole pesos).
 *
 * Supported shapes (and OCR variants):
 * - CO:     100.000,00 | $ 1.250.500,50 | 50.000
 * - Nequi:  100,000,00 (comma thousands + comma decimals)
 * - US:     100,000.00 | 50,000
 * - spaces: 100 000,00 | 100 000
 * - plain:  100000
 * - OCR:    100.000.00 (last 2-digit group as decimals)
 */
export function parseCopAmount(raw: string): number | null {
  let cleaned = raw
    .replace(/\u00a0/g, " ")
    .replace(/\$/g, "")
    .replace(/cop/gi, "")
    .replace(/pesos?/gi, "")
    .replace(/['`´]/g, "")
    .trim();

  if (!cleaned) return null;

  // Normalize thin spaces used as thousand separators.
  cleaned = cleaned.replace(/(\d)\s+(?=\d{3}(\D|$))/g, "$1");
  cleaned = cleaned.replace(/\s/g, "");
  cleaned = cleaned.replace(/[^\d.,]/g, "");
  if (!cleaned || !/\d/.test(cleaned)) return null;

  let normalized = cleaned;

  // Nequi: 100,000,00
  if (/^\d{1,3}(,\d{3})+,\d{2}$/.test(normalized)) {
    normalized = normalized.replace(/,\d{2}$/, "").replace(/,/g, "");
  }
  // CO: 100.000,00 / 1.250.500,5
  else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "").replace(/,\d{1,2}$/, "");
  }
  // US: 100,000.00
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "").replace(/\.\d{1,2}$/, "");
  }
  // OCR mix: 100.000.00 (dots only, last group 2 digits → decimals)
  else if (/^\d{1,3}(\.\d{3})+\.\d{2}$/.test(normalized)) {
    normalized = normalized.replace(/\.\d{2}$/, "").replace(/\./g, "");
  }
  // Decimals only: 250000,00 / 250000.00
  else if (/^\d+[.,]\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/[.,]\d{1,2}$/, "");
  }
  // Thousands dots only: 50.000
  else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  // Thousands commas only: 50,000
  else if (/^\d{1,3}(,\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "");
  }
  // Ambiguous single separator with 3 fraction digits → thousands (50.000 style already covered;
  // 100,000 covered). If 1–2 digits after separator, treat as decimals (covered above).
  else {
    normalized = normalized.replace(/[^\d]/g, "");
  }

  if (!normalized) return null;
  const value = Number.parseInt(normalized, 10);
  return Number.isFinite(value) ? value : null;
}

export function formatCop(value: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

/** Digits only (internal numeric string). */
export function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Live input mask: 100000 → "100.000" (CO thousand dots, no decimals).
 * Returns empty string if there are no digits yet.
 */
export function formatCopThousandsInput(raw: string): string {
  const digits = digitsOnly(raw);
  if (!digits) return "";
  // Avoid leading zeros clutter (keep a single 0).
  const normalized = digits.replace(/^0+(?=\d)/, "");
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function amountsMatch(declared: number, read: number): boolean {
  if (declared <= 0 || read <= 0) return false;
  const delta = Math.abs(declared - read);
  const base = Math.max(declared, read);
  return delta / base <= MATCH_TOLERANCE;
}

export function buildWhatsAppUrl(payload: {
  bank: string;
  declared: number;
  read: number;
  name?: string;
  lastName?: string;
  phone?: string;
  documentId?: string;
  email?: string;
  amount?: number;
  days?: number;
  total?: number;
}): string {
  const fullName = [payload.name, payload.lastName].filter(Boolean).join(" ");
  const lines = [
    "Hola Credito Ya, mi saldo fue verificado y quiero continuar el desembolso.",
    payload.amount != null ? `Monto: ${formatCop(payload.amount)}` : null,
    payload.days != null ? `Plazo: ${payload.days} días` : null,
    payload.total != null ? `Total a pagar: ${formatCop(payload.total)}` : null,
    fullName ? `Nombre: ${fullName}` : null,
    payload.documentId ? `Cédula: ${payload.documentId}` : null,
    payload.phone ? `Celular: ${payload.phone}` : null,
    payload.email ? `Correo: ${payload.email}` : null,
    `Banco: ${payload.bank}`,
    `Saldo declarado: ${formatCop(payload.declared)}`,
    `Saldo en captura (verificado): ${formatCop(payload.read)}`,
  ].filter(Boolean);

  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`;
}
