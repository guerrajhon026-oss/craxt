const MAX_BYTES = 6 * 1024 * 1024;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function sniffImageMime(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46
  ) {
    return "image/gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function readUploadBuffer(
  value: FormDataEntryValue | null,
): Promise<
  | { ok: true; buffer: Buffer; mime: string }
  | { ok: false; message: string }
> {
  if (value == null || typeof value === "string") {
    return {
      ok: false,
      message:
        "Sube una captura del saldo. Si ya la subiste, inténtalo de nuevo o corrige el saldo.",
    };
  }

  // Hosted runtimes often give Blob, not File.
  if (typeof Blob === "undefined" || !(value instanceof Blob)) {
    return {
      ok: false,
      message:
        "Sube una captura del saldo. Si ya la subiste, inténtalo de nuevo o corrige el saldo.",
    };
  }

  if (value.size <= 0 || value.size > MAX_BYTES) {
    return {
      ok: false,
      message:
        "La captura es inválida o demasiado pesada (máx. 6 MB). Sube otra o corrige el saldo.",
    };
  }

  const buffer = Buffer.from(await value.arrayBuffer());
  const sniffed = sniffImageMime(buffer);
  const declared = (value.type || "").toLowerCase();
  const mime = sniffed || (declared in EXT_BY_MIME ? declared : null);

  if (!mime) {
    return {
      ok: false,
      message:
        "Formato no soportado. Usa JPG o PNG de tu captura, o corrige el saldo.",
    };
  }

  return { ok: true, buffer, mime };
}
