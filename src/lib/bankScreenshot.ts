/**
 * Heuristic: does OCR text look like a real Colombian bank/fintech app
 * home/session screenshot (not a photo of handwritten paper)?
 */

const BANK_BRANDS = [
  "nequi",
  "bancolombia",
  "davivienda",
  "daviplata",
  "bbva",
  "banco de bogota",
  "banco de bogotá",
  "banco popular",
  "scotiabank",
  "colpatria",
  "a la mano",
  "bancolombia a la mano",
  "dale",
  "rappipay",
  "lulo bank",
];

const BALANCE_LABELS = [
  "saldo",
  "disponible",
  "cuenta de ahorros",
  "cuenta de ahorro",
  "ahorros",
  "total",
  "tu plata",
  "saldo disponible",
  "saldo total",
  "saldo en cuenta",
  "saldo actual",
];

const APP_CHROME = [
  "inicio",
  "movimientos",
  "servicios",
  "favoritos",
  "bolsillos",
  "transferir",
  "enviar",
  "recargar",
  "pagar",
  "hola",
  "notificaciones",
  "productos",
  "cuentas",
  "tarjeta",
  "creditos",
  "créditos",
];

function countHits(text: string, needles: string[]): number {
  let n = 0;
  for (const needle of needles) {
    if (text.includes(needle)) n += 1;
  }
  return n;
}

export type BankScreenshotCheck = {
  ok: boolean;
  brandHits: number;
  labelHits: number;
  chromeHits: number;
  reason?: string;
};

export function assessBankScreenshot(ocrText: string): BankScreenshotCheck {
  const text = (ocrText || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\u00a0/g, " ");

  const brandHits = countHits(text, BANK_BRANDS);
  const labelHits = countHits(text, BALANCE_LABELS);
  const chromeHits = countHits(text, APP_CHROME);

  // Real bank home screens almost always show a balance label + brand or chrome.
  if (labelHits >= 1 && (brandHits >= 1 || chromeHits >= 2)) {
    return { ok: true, brandHits, labelHits, chromeHits };
  }

  // Strong brand + chrome even if OCR missed "saldo" wording.
  if (brandHits >= 1 && chromeHits >= 2) {
    return { ok: true, brandHits, labelHits, chromeHits };
  }

  // Multiple balance labels + some chrome (OCR garbled brand).
  if (labelHits >= 2 && chromeHits >= 1) {
    return { ok: true, brandHits, labelHits, chromeHits };
  }

  return {
    ok: false,
    brandHits,
    labelHits,
    chromeHits,
    reason: "missing_bank_ui",
  };
}

export function looksLikeBankScreenshot(ocrText: string): boolean {
  return assessBankScreenshot(ocrText).ok;
}
