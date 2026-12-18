export const MIN_BALANCE_COP = 50_000;
export const WHATSAPP_NUMBER = "573238946374";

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

export function makeVerifyRef(): string {
  const n = Math.floor(Math.random() * 1_000_000);
  return `CY-${String(n).padStart(6, "0")}`;
}

export type WhatsAppApplicant = {
  bank?: string;
  declared?: number;
  read?: number;
  name?: string;
  lastName?: string;
  documentId?: string;
  phone?: string;
  email?: string;
  amount?: number;
  days?: number;
  total?: number;
  refCode?: string;
};

function applicantWhatsAppLines(payload?: WhatsAppApplicant): string[] {
  const fullName = [payload?.name, payload?.lastName].filter(Boolean).join(" ");
  return [
    fullName ? `Nombre: ${fullName}` : null,
    payload?.documentId ? `Cédula: ${payload.documentId}` : null,
    payload?.phone ? `Celular: ${payload.phone}` : null,
    payload?.email ? `Correo: ${payload.email}` : null,
    payload?.bank ? `Banco: ${payload.bank}` : null,
    payload?.amount != null ? `Monto pedido: ${formatCop(payload.amount)}` : null,
    payload?.days != null ? `Plazo: ${payload.days} días` : null,
    payload?.total != null ? `Total a pagar: ${formatCop(payload.total)}` : null,
    payload?.declared != null
      ? `Saldo declarado: ${formatCop(payload.declared)}`
      : null,
    payload?.read != null ? `Saldo en captura: ${formatCop(payload.read)}` : null,
  ].filter((line): line is string => Boolean(line));
}

/** WhatsApp deep link with the full solicitud for advisors. */
export function buildWhatsAppUrl(payload?: WhatsAppApplicant): string {
  const ref = payload?.refCode || makeVerifyRef();
  const lines = [
    "Hola Credito Ya, completé la verificación de saldo y deseo continuar con el desembolso.",
    ...applicantWhatsAppLines(payload),
    `Referencia: ${ref}`,
  ];
  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`;
}

/** Fallback when automatic OCR cannot read the balance — ask for manual review. */
export function buildManualReviewWhatsAppUrl(
  opts?: WhatsAppApplicant & { declaredLabel?: string },
): string {
  const lines = [
    "Hola Credito Ya, la verificación automática no pudo leer mi saldo.",
    "Adjunto la captura de mi app bancaria para revisión manual.",
    ...applicantWhatsAppLines({
      ...opts,
      declared: opts?.declared,
      read: undefined,
    }),
    !opts?.declared && opts?.declaredLabel
      ? `Saldo declarado: ${opts.declaredLabel}`
      : null,
    `Referencia: ${opts?.refCode || makeVerifyRef()}`,
  ].filter((line): line is string => Boolean(line));
  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`;
}

/** Only allow our official wa.me number (blocks javascript:/open redirects). */
export function isSafeWhatsAppUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname !== "wa.me") return false;
    if (parsed.username || parsed.password) return false;
    const path = parsed.pathname.replace(/\/$/, "") || "/";
    if (path !== `/${WHATSAPP_NUMBER}`) return false;
    // Only the prefilled text query is allowed.
    for (const key of parsed.searchParams.keys()) {
      if (key !== "text") return false;
    }
    return true;
  } catch {
    return false;
  }
}
