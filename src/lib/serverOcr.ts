import { createWorker } from "tesseract.js";
import { extractBalanceFromText } from "./extract";

export type ServerOcrResult = {
  amount: number | null;
  source: "label" | "largest" | "none";
  confidence: number;
  rawText: string;
};

/** One Tesseract job at a time per instance. */
const MAX_CONCURRENT = 1;
/**
 * Cold start of tesseract.wasm on hosting can exceed 12s.
 * Keep a firm cap, but allow the first recognize to finish.
 */
const OCR_TIMEOUT_MS = 35_000;
/** Do not pile up waiting OCR work under load. */
const MAX_QUEUE = 2;

let active = 0;
const waitQueue: Array<() => void> = [];

export class OcrBusyError extends Error {
  constructor() {
    super("OCR_BUSY");
    this.name = "OcrBusyError";
  }
}

async function withOcrSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    if (waitQueue.length >= MAX_QUEUE) {
      throw new OcrBusyError();
    }
    await new Promise<void>((resolve) => {
      waitQueue.push(resolve);
    });
  }
  active += 1;
  try {
    return await fn();
  } finally {
    active -= 1;
    const next = waitQueue.shift();
    if (next) next();
  }
}

/**
 * Run OCR on a bank screenshot buffer. Server-only — never trust client OCR.
 */
export async function readBalanceFromImage(
  image: Buffer,
): Promise<ServerOcrResult> {
  return withOcrSlot(() => recognizeBalance(image));
}

async function recognizeBalance(image: Buffer): Promise<ServerOcrResult> {
  const worker = await createWorker("eng", 1, {
    logger: () => undefined,
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void worker.terminate().catch(() => undefined);
  }, OCR_TIMEOUT_MS);

  try {
    const {
      data: { text, confidence },
    } = await worker.recognize(image);
    if (timedOut) {
      throw new Error("OCR_TIMEOUT");
    }
    const extracted = extractBalanceFromText(text || "");
    return {
      amount: extracted.amount,
      source: extracted.source,
      confidence: confidence ?? 0,
      rawText: extracted.rawText.slice(0, 4000),
    };
  } catch (err) {
    if (timedOut) {
      throw new Error("OCR_TIMEOUT");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    await worker.terminate().catch(() => undefined);
  }
}
