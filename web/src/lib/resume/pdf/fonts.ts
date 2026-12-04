import { Font } from '@react-pdf/renderer';

let registered = false;

/**
 * Use PDF built-in Helvetica family only.
 * Custom webfonts require every weight/style combo; missing italic crashes export.
 */
export function ensurePdfFontsRegistered(): void {
  if (registered) return;
  registered = true;
  try {
    Font.registerHyphenationCallback((word) => [word]);
  } catch {
    // ignore
  }
}

export const PDF_FONT_FAMILY = 'Helvetica';
export const PDF_FONT_FALLBACK = 'Helvetica';
