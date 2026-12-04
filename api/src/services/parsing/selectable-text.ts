export const SCANNED_PDF_MESSAGE =
  "This PDF has no selectable text. Upload a text-based PDF. Scanned or image-only files are not supported.";

/**
 * True only when the extracted text is missing or has no letters or digits.
 * A short text-based PDF is not treated as scanned.
 */
export function isSelectableTextAbsent(text: string | null | undefined): boolean {
  const withoutMarkers = (text ?? "").replace(/--\s*\d+\s+of\s+\d+\s*--/gi, " ");
  const trimmed = withoutMarkers.replace(/\s+/g, " ").trim();
  if (!trimmed) return true;
  return !/[A-Za-z0-9]/.test(trimmed);
}

export function scannedPdfError(): Error & { code: string } {
  return Object.assign(new Error(SCANNED_PDF_MESSAGE), { code: "SCANNED_PDF" });
}
