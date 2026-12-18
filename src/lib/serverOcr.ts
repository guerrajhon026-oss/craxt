import { createWorker } from "tesseract.js";
import { extractBalanceFromText } from "./extract";

export type ServerOcrResult = {
  amount: number | null;
  source: "label" | "largest" | "none";
  confidence: number;
  rawText: string;
};

/**
 * Run OCR on a bank screenshot buffer. Server-only — never trust client OCR.
 */
export async function readBalanceFromImage(
  image: Buffer,
): Promise<ServerOcrResult> {
  const worker = await createWorker("eng", 1, {
    logger: () => undefined,
  });

  try {
    const {
      data: { text, confidence },
    } = await worker.recognize(image);
    const extracted = extractBalanceFromText(text || "");
    return {
      amount: extracted.amount,
      source: extracted.source,
      confidence: confidence ?? 0,
      rawText: extracted.rawText.slice(0, 8000),
    };
  } finally {
    await worker.terminate();
  }
}
