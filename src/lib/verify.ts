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
  makeVerifyRef,
} from "./money";

export type VerifyOutcome =
  | {
      ok: true;
      status: "verified";
      message: string;
      whatsappUrl: string;
      declared: number;
      read: number;
      refCode: string;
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
      refCode?: string;
    };

export function evaluateVerification(input: {
  bank: string;
  declared: number;
  read: number | null;
  ocrText?: string;
  name?: string;
  lastName?: string;
  documentId?: string;
  phone?: string;
  email?: string;
  amount?: number;
  days?: number;
  total?: number;
}): VerifyOutcome {
  const { declared, read, ocrText } = input;
  const refCode = makeVerifyRef();

  // Reject edited / paper fraud signals visible in OCR before money rules.
  const ocrAuth = assessOcrAuthenticity(ocrText || "");
  if (!ocrAuth.ok) {
    return {
      ok: false,
      status: "not_authentic",
      message: authenticityMessage(ocrAuth.reason),
      declared,
      read,
      refCode,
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
      refCode,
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
      refCode,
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
      refCode,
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
      refCode,
    };
  }

  const whatsappUrl = buildWhatsAppUrl({
    bank: input.bank,
    name: input.name,
    lastName: input.lastName,
    documentId: input.documentId,
    phone: input.phone,
    email: input.email,
    amount: input.amount,
    days: input.days,
    total: input.total,
    declared,
    read,
    refCode,
  });
  if (!isSafeWhatsAppUrl(whatsappUrl)) {
    return {
      ok: false,
      status: "unreadable",
      message:
        "No pudimos preparar el enlace de WhatsApp. Inténtalo de nuevo en un momento.",
      declared,
      read,
      refCode,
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
    refCode,
  };
}
