export const MIN_BALANCE_COP = 50_000;
export const MATCH_TOLERANCE = 0.01; // ±1%
export const WHATSAPP_NUMBER = "573113008462";

/**
 * Parse Colombian / Nequi-style money strings into integer COP (pesos).
 *
 * Handles:
 * - CO:        100.000,00  /  $ 100.000,00
 * - Nequi odd: 100,000,00  /  $ 100,000,00  (comma thousands + comma decimals)
 * - US-ish:    100,000.00
 * - plain:     100000 / 50.000 / 50,000
 */
export function parseCopAmount(raw: string): number | null {
  let cleaned = raw
    .replace(/\u00a0/g, " ")
    .replace(/\s/g, "")
    .replace(/\$/g, "")
    .replace(/cop/gi, "")
    .replace(/pesos?/gi, "");

  if (!cleaned) return null;

  // Keep only digits and separators.
  cleaned = cleaned.replace(/[^\d.,]/g, "");
  if (!cleaned || !/\d/.test(cleaned)) return null;

  let normalized = cleaned;

  // Nequi large: 100,000,00  (groups of 3 with commas + last ,DD decimals)
  if (/^\d{1,3}(,\d{3})+,\d{2}$/.test(normalized)) {
    normalized = normalized.replace(/,\d{2}$/, "").replace(/,/g, "");
  }
  // CO classic: 100.000,00 or 1.250.500,50
  else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "").replace(/,\d{1,2}$/, "");
  }
  // US: 100,000.00
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "").replace(/\.\d{1,2}$/, "");
  }
  // Only decimals: 100000,00 or 100000.00
  else if (/^\d+[.,]\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/[.,]\d{1,2}$/, "");
  }
  // Thousands only with dots: 50.000 / 1.250.000
  else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  // Thousands only with commas: 50,000 / 1,250,000
  else if (/^\d{1,3}(,\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "");
  }
  // Fallback: strip separators (last resort)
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
    `Saldo en captura: ${formatCop(payload.read)}`,
  ].filter(Boolean);

  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`;
}
