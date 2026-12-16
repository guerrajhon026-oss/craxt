export const MIN_BALANCE_COP = 50_000;
export const MATCH_TOLERANCE = 0.01; // ±1%
export const WHATSAPP_NUMBER = "573113008462";

/** Parse Colombian-style money strings into integer COP. */
export function parseCopAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/\s/g, "")
    .replace(/\$/g, "")
    .replace(/cop/gi, "")
    .replace(/pesos?/gi, "");

  if (!cleaned) return null;

  let normalized = cleaned;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "").replace(/,.*/, "");
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "").replace(/\..*/, "");
  } else if (/^\d+[.,]\d{1,2}$/.test(normalized)) {
    normalized = normalized.replace(/[.,].*/, "");
  } else {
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
