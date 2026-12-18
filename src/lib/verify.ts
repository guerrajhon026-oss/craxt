import {
  assessOcrAuthenticity,
  authenticityMessage,
} from "./imageAuthenticity";
import { looksLikeBankScreenshot } from "./bankScreenshot";
import {
  MIN_BALANCE_COP,
  buildWhatsAppUrl,
  formatCop,
  isSafeWhatsAppUrl,
} from "./money";

export type VerifyOutcome =
  | {
      ok: true;
      status: "verified";
      message: string;
      whatsappUrl: string;
      declared: number;
      read: number;
    }
  | {
      ok: false;
      status:
        | "mismatch"
        | "below_minimum"
        | "unreadable"
        | "not_bank_screenshot"
        | "not_authentic";
      message: string;
      declared: number;
      read: number | null;
    };

export function evaluateVerification(input: {
  bank: string;
  declared: number;
  read: number | null;
  ocrText?: string;
  name?: string;
  lastName?: string;
  phone?: string;
  documentId?: string;
  email?: string;
  amount?: number;
  days?: number;
  total?: number;
}): VerifyOutcome {
  const { declared, read, ocrText } = input;

  // Reject edited / paper fraud signals visible in OCR before money rules.
  const ocrAuth = assessOcrAuthenticity(ocrText || "");
  if (!ocrAuth.ok) {
    return {
      ok: false,
      status: "not_authentic",
      message: authenticityMessage(ocrAuth.reason),
      declared,
      read,
    };
  }

  // Reject paper / handwritten / non-app photos before money rules.
  if (!looksLikeBankScreenshot(ocrText || "")) {
    return {
      ok: false,
      status: "not_bank_screenshot",
      message:
        "La imagen no parece una captura real de tu app bancaria (Nequi, Bancolombia, Davivienda, etc.). Sube una captura de la pantalla de inicio donde se vea la marca y el saldo (Cuenta / Saldo / Total). No uses fotos de papel ni números escritos a mano.",
      declared,
      read,
    };
  }

  if (read === null) {
    return {
      ok: false,
      status: "unreadable",
      message:
        "No pudimos leer el saldo de tu captura. Por favor corrige el saldo declarado o sube una captura más clara donde se vea el saldo.",
      declared,
      read: null,
    };
  }

  // Only the amount read from the capture is gated by the minimum.
  if (read < MIN_BALANCE_COP) {
    return {
      ok: false,
      status: "below_minimum",
      message: `El saldo en la captura (${formatCop(read)}) es menor al mínimo ${formatCop(MIN_BALANCE_COP)}. Por favor corrige el saldo e inténtalo de nuevo.`,
      declared,
      read,
    };
  }

  // Capture may be HIGHER than declared — that is OK. Block only if lower.
  if (read < declared) {
    return {
      ok: false,
      status: "mismatch",
      message: `El saldo en la captura (${formatCop(read)}) es menor al declarado (${formatCop(declared)}). Por favor corrige el saldo.`,
      declared,
      read,
    };
  }

  const whatsappUrl = buildWhatsAppUrl();
  if (!isSafeWhatsAppUrl(whatsappUrl)) {
    return {
      ok: false,
      status: "unreadable",
      message:
        "No pudimos preparar el enlace de WhatsApp. Inténtalo de nuevo en un momento.",
      declared,
      read,
    };
  }

  return {
    ok: true,
    status: "verified",
    message:
      "Saldo verificado. Te mandaremos a WhatsApp para seguir con el proceso de desembolso.",
    whatsappUrl,
    declared,
    read,
  };
}
