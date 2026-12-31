/**
 * Heuristics: reject edited exports and camera re-shots of a screen.
 * Not cryptographic proof — catches common fraud (Photoshop/PicsArt/etc.).
 */

export type AuthenticityVerdict = {
  ok: boolean;
  reason?:
    | "editor_metadata"
    | "editor_ui"
    | "camera_reshoot"
    | "paper_or_handwriting"
    | "fake_bank_ui";
  detail?: string;
};

/** Software / XMP / PNG text that indicates an image editor export. */
const EDITOR_MARKERS: RegExp[] = [
  /adobe\s*photoshop/i,
  /adobe\s*imageready/i,
  /adobe\s*lightroom/i,
  /\bphotoshop\b/i,
  /\bgimp\b/i,
  /paint\.net/i,
  /affinity\s*photo/i,
  /pixelmator/i,
  /photopea/i,
  /picsart/i,
  /\bcanva\b/i,
  /snapseed/i,
  /facetune/i,
  /\bvsco\b/i,
  /pixlr/i,
  /corel\s*paint/i,
  /illustrator/i,
  /after\s*effects/i,
  /capcut/i,
  /ibispaint/i,
  /procreate/i,
  /clip\s*studio/i,
  /skylum\s*luminar/i,
  /capture\s*one/i,
  /dxo\s*photolab/i,
  /affinity\s*designer/i,
  /microsoft\s*paint/i,
  /paint\s*3d/i,
  /fotoshop/i,
  /photo\s*editor/i,
  /image\s*editor/i,
];

const CAMERA_MAKES =
  /Apple|samsung|Xiaomi|HUAWEI|Huawei|motorola|OnePlus|Google|Sony|OPPO|vivo|realme|Nokia|Canon|NIKON|FUJIFILM|LG Electronics/i;

/** OCR chrome that belongs to editors, not bank apps. */
const EDITOR_OCR_MARKERS: RegExp[] = [
  /\bphotoshop\b/i,
  /\bpicsart\b/i,
  /\bcanva\b/i,
  /\bsnapseed\b/i,
  /\bphotopea\b/i,
  /\bgimp\b/i,
  /\blayers?\b/i,
  /\bexport(?:ar)?\s+as\b/i,
  /\bexportar\s+como\b/i,
  /\bunlock\s+pro\b/i,
  /\beditar\s+foto\b/i,
  /\btext\s+tool\b/i,
  /\bherramienta\s+texto\b/i,
];

/**
 * Fake / modded bank UI signals (edited Nequi-style mocks, overlays, typos).
 */
const FAKE_BANK_UI_MARKERS: RegExp[] = [
  /\bdola\s*ai\b/i,
  /\bdolt\s*al\b/i, // OCR of "Dola AI"
  /\bbolslics\b/i,
  /\bbolslios\b/i,
  /\bfake\s*nequi\b/i,
  /\bdemo\s*nequi\b/i,
];

/** Paper / handwritten receipt fraud signals in OCR. */
const PAPER_OCR_MARKERS: RegExp[] = [
  /\bescriba\b/i,
  /\bescrito\s+a\s+mano\b/i,
  /\bhoja\b.*\bpapel\b/i,
  /\bpapel\b.*\bhoja\b/i,
  /\bnota\s+adhesiva\b/i,
  /\bpost[-\s]?it\b/i,
  /\blibret[ao]\b/i,
  /\bcuaderno\b/i,
  /\bfactura\s+manual\b/i,
];

function scanLatin1(buf: Buffer): string {
  const head = buf.subarray(0, Math.min(buf.length, 256_000)).toString("latin1");
  if (buf.length <= 320_000) return head;
  const tail = buf.subarray(buf.length - 64_000).toString("latin1");
  return `${head}\n${tail}`;
}

function findMarker(haystack: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = haystack.match(re);
    if (m) return m[0];
  }
  return null;
}

/**
 * Inspect file bytes (EXIF / XMP / PNG text) before OCR.
 */
export function assessImageBuffer(buf: Buffer): AuthenticityVerdict {
  const haystack = scanLatin1(buf);

  const editor = findMarker(haystack, EDITOR_MARKERS);
  if (editor) {
    return {
      ok: false,
      reason: "editor_metadata",
      detail: editor.slice(0, 40),
    };
  }

  // Camera capture metadata → photo of a screen, not an OS screenshot.
  const hasCameraMake = CAMERA_MAKES.test(haystack);
  const hasDateTimeOriginal = /DateTimeOriginal/i.test(haystack);
  const hasLensFields =
    /\b(LensModel|FNumber|ExposureTime|ISOSpeedRatings|FocalLength)\b/i.test(
      haystack,
    );
  const looksLikeScreenshotSoft =
    /screenshot|screen\s*shot|captura de pantalla/i.test(haystack);

  if (
    hasCameraMake &&
    (hasDateTimeOriginal || hasLensFields) &&
    !looksLikeScreenshotSoft
  ) {
    return {
      ok: false,
      reason: "camera_reshoot",
      detail: "camera_exif",
    };
  }

  return { ok: true };
}

/**
 * Inspect OCR text for editor UI or paper/handwriting fraud.
 */
export function assessOcrAuthenticity(ocrText: string): AuthenticityVerdict {
  const text = ocrText || "";

  const editorUi = findMarker(text, EDITOR_OCR_MARKERS);
  if (editorUi) {
    return {
      ok: false,
      reason: "editor_ui",
      detail: editorUi.slice(0, 40),
    };
  }

  const fakeUi = findMarker(text, FAKE_BANK_UI_MARKERS);
  if (fakeUi) {
    return {
      ok: false,
      reason: "fake_bank_ui",
      detail: fakeUi.slice(0, 40),
    };
  }

  const paper = findMarker(text, PAPER_OCR_MARKERS);
  if (paper) {
    return {
      ok: false,
      reason: "paper_or_handwriting",
      detail: paper.slice(0, 40),
    };
  }

  return { ok: true };
}

export function authenticityMessage(
  reason: AuthenticityVerdict["reason"],
): string {
  switch (reason) {
    case "editor_metadata":
    case "editor_ui":
      return "La imagen parece editada con un programa de fotos. Sube una captura directa de tu app bancaria, sin montajes ni texto agregado.";
    case "fake_bank_ui":
      return "La captura no parece la interfaz oficial de tu banco (hay elementos o textos que no coinciden). Sube un screenshot directo desde la app.";
    case "camera_reshoot":
      return "Parece una foto de la pantalla, no una captura. En tu celular usa Captura / Screenshot de la app bancaria y súbela sin fotografiar el teléfono.";
    case "paper_or_handwriting":
      return "No aceptamos fotos de papel ni números escritos a mano. Sube una captura real de la pantalla de inicio de tu app bancaria.";
    default:
      return "No pudimos confirmar que la captura sea auténtica. Sube una captura directa de tu app bancaria.";
  }
}
