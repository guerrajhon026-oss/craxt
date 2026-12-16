"use client";

import { createWorker } from "tesseract.js";
import { extractBalanceFromText } from "./extract";

export async function readBalanceInBrowser(file: File): Promise<{
  amount: number | null;
  source: "label" | "largest" | "none";
  confidence: number;
  rawText: string;
}> {
  const worker = await createWorker("eng", 1, {
    logger: () => undefined,
  });

  try {
    const {
      data: { text, confidence },
    } = await worker.recognize(file);
    const extracted = extractBalanceFromText(text || "");
    return {
      amount: extracted.amount,
      source: extracted.source,
      confidence: confidence ?? 0,
      rawText: extracted.rawText,
    };
  } finally {
    await worker.terminate();
  }
}
