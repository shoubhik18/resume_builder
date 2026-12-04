import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { A4_WIDTH_PX, A4_HEIGHT_PX } from '@/lib/resume/page-layout';

const CAPTURE_SCALE = 2;
/** Inner page margin in CSS px @ 96dpi — keeps content off the paper edge. */
const PAGE_MARGIN_PX = 48;
/** Minimum page fill before allowing an early break. */
const MIN_PAGE_FILL = 0.42;
/** Primary search window above the ideal cut (CSS px). */
const BREAK_SEARCH_PX = 120;
/** If no clean gutter is found, keep searching this far (CSS px). */
const BREAK_SEARCH_FALLBACK_PX = 220;
/** Max ink fraction for a row to count as a safe gutter. */
const GUTTER_INK_MAX = 0.012;
/** Prefer gutters at least this tall (canvas px). */
const MIN_GUTTER_RUN = Math.max(2, Math.round(2 * CAPTURE_SCALE));

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

/** Cached Google Fonts CSS — avoids html-to-image SecurityError on cross-origin cssRules. */
let cachedFontEmbedCSS: string | null = null;

function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

/**
 * Fetch stylesheet text for remote font links. Reading sheet.cssRules on
 * fonts.googleapis.com throws SecurityError (CORS); fetch() works fine.
 */
async function getFontEmbedCSS(): Promise<string> {
  if (cachedFontEmbedCSS != null) return cachedFontEmbedCSS;

  const hrefs = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map((node) => (node as HTMLLinkElement).href)
    .filter((href) => /fonts\.googleapis\.com/i.test(href));

  const chunks: string[] = [];
  await Promise.all(
    hrefs.map(async (href) => {
      try {
        const res = await fetch(href, { mode: 'cors', credentials: 'omit' });
        if (res.ok) chunks.push(await res.text());
      } catch {
        // Ignore — capture still works with already-loaded document fonts.
      }
    })
  );

  // Non-empty string skips html-to-image's cssRules walk (which spams the console).
  cachedFontEmbedCSS = chunks.join('\n') || '/* local fonts */';
  return cachedFontEmbedCSS;
}

/** lab()/oklch() → rgb() so foreignObject capture keeps real ink. */
function flattenComputedColors(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  for (const node of nodes) {
    const cs = getComputedStyle(node);
    if (cs.color) node.style.color = cs.color;
    if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') {
      node.style.backgroundColor = cs.backgroundColor;
    }
    if (cs.borderColor) node.style.borderColor = cs.borderColor;
    if (cs.opacity && cs.opacity !== '1') node.style.opacity = '1';
  }
}

function rowInkFraction(data: Uint8ClampedArray, width: number, y: number): number {
  const rowStart = y * width * 4;
  let ink = 0;
  const sampleStep = Math.max(1, Math.floor(width / 220));
  let samples = 0;
  for (let x = 0; x < width; x += sampleStep) {
    const i = rowStart + x * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    samples += 1;
    if (a > 8 && (r < 250 || g < 250 || b < 250)) ink += 1;
  }
  return samples > 0 ? ink / samples : 0;
}

function buildInkProfile(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const profile = new Float32Array(height);
  for (let y = 0; y < height; y += 1) {
    profile[y] = rowInkFraction(data, width, y);
  }
  return profile;
}

function findContentBottomFromProfile(profile: Float32Array): number {
  for (let y = profile.length - 1; y >= 0; y -= 1) {
    if (profile[y] > 0.015) {
      return Math.min(profile.length, y + Math.ceil(6 * CAPTURE_SCALE));
    }
  }
  return profile.length;
}

function pageHasInk(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const step = 8;
  for (let i = 0; i < data.length; i += 4 * step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a > 16 && (r < 248 || g < 248 || b < 248)) return true;
  }
  return false;
}

/**
 * Find a whitespace gutter near idealY. Never returns a cut through dense ink
 * when a gutter exists anywhere in the search window (extends search if needed).
 */
function findGutterBreakY(
  profile: Float32Array,
  idealY: number,
  primarySearch: number,
  fallbackSearch: number,
  minY: number
): number {
  const height = profile.length;
  const clampIdeal = Math.max(1, Math.min(height - 1, idealY));

  const searchOnce = (start: number, end: number): number | null => {
    const lo = Math.max(1, minY, start);
    const hi = Math.min(height - 1, end);
    if (lo >= hi) return null;

    let bestCenter = -1;
    let bestRun = 0;
    let bestDist = Infinity;

    let runStart = -1;
    for (let y = lo; y <= hi; y += 1) {
      const isGutter = profile[y] <= GUTTER_INK_MAX;
      if (isGutter) {
        if (runStart < 0) runStart = y;
      }
      if ((!isGutter || y === hi) && runStart >= 0) {
        const runEnd = isGutter && y === hi ? y : y - 1;
        const runLen = runEnd - runStart + 1;
        if (runLen >= MIN_GUTTER_RUN) {
          // Break in the middle of the gutter so neither page clips antialiased edges
          const center = Math.floor((runStart + runEnd) / 2);
          const dist = Math.abs(clampIdeal - center);
          // Prefer longer gutters, then closer to ideal
          if (
            runLen > bestRun + 1 ||
            (Math.abs(runLen - bestRun) <= 1 && dist < bestDist) ||
            (runLen === bestRun && dist < bestDist)
          ) {
            bestRun = runLen;
            bestDist = dist;
            bestCenter = center;
          }
        }
        runStart = -1;
      }
    }
    return bestCenter > 0 ? bestCenter : null;
  };

  const primary = searchOnce(clampIdeal - primarySearch, clampIdeal);
  if (primary != null) return primary;

  const fallback = searchOnce(clampIdeal - fallbackSearch, clampIdeal);
  if (fallback != null) return fallback;

  // Absolute last resort: lowest-ink row in the fallback window (still better than a hard cut)
  const lo = Math.max(1, minY, clampIdeal - fallbackSearch);
  const hi = clampIdeal;
  let bestY = hi;
  let bestInk = Number.POSITIVE_INFINITY;
  for (let y = hi; y >= lo; y -= 1) {
    if (profile[y] < bestInk) {
      bestInk = profile[y];
      bestY = y;
    }
  }
  return bestY;
}

/**
 * Capture a resume preview DOM node and build an A4 multi-page PDF
 * without cutting through text and without trailing blank pages.
 */
export async function exportPreviewPdf(
  element: HTMLElement | null,
  fileName: string
): Promise<{ pageCount: number; blob: Blob | null; fileName: string | null; error: string | null }> {
  if (!element) {
    return { pageCount: 0, blob: null, fileName: null, error: 'Resume preview is not ready to export.' };
  }

  // Never mutate the live measure/preview node — leftover styles blank later exports.
  const host = document.createElement('div');
  host.setAttribute('data-resume-pdf-capture', 'true');
  host.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    `width:${A4_WIDTH_PX}px`,
    'background:#ffffff',
    'opacity:1',
    'pointer-events:none',
    'z-index:2147483646',
    'overflow:visible',
    'transform:translateX(-120vw)',
  ].join(';');

  try {
    const clone = element.cloneNode(true) as HTMLElement;
    clone.classList.remove(
      'opacity-0',
      'absolute',
      'pointer-events-none',
      'no-print',
      'invisible',
      'hidden'
    );
    clone.style.cssText = [
      'position:relative',
      'left:0',
      'top:0',
      'opacity:1',
      'visibility:visible',
      `width:${A4_WIDTH_PX}px`,
      'background:#ffffff',
      'transform:none',
      'overflow:visible',
      'pointer-events:none',
      'display:block',
    ].join(';');

    host.appendChild(clone);
    document.body.appendChild(host);
    await waitForPaint();

    flattenComputedColors(clone);
    await waitForPaint();

    const fontEmbedCSS = await getFontEmbedCSS();

    const canvas = await toCanvas(clone, {
      pixelRatio: CAPTURE_SCALE,
      backgroundColor: '#ffffff',
      width: A4_WIDTH_PX,
      cacheBust: true,
      // Pre-fetched CSS — do not let html-to-image touch cross-origin cssRules
      fontEmbedCSS,
      style: {
        opacity: '1',
        visibility: 'visible',
        transform: 'none',
        overflow: 'visible',
      },
    });

    if (!canvas.width || !canvas.height) {
      return { pageCount: 0, blob: null, fileName: null, error: 'Could not capture resume preview.' };
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { pageCount: 0, blob: null, fileName: null, error: 'Canvas is unavailable in this browser.' };
    }

    const full = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const profile = buildInkProfile(full.data, canvas.width, canvas.height);
    let contentBottom = findContentBottomFromProfile(profile);
    if (contentBottom < CAPTURE_SCALE * 40) {
      return {
        pageCount: 0,
        blob: null,
        fileName: null,
        error: `Resume preview captured as empty. (canvas ${canvas.width}x${canvas.height})`,
      };
    }

    const usableHeightCanvas = Math.max(
      1,
      Math.floor((A4_HEIGHT_PX - PAGE_MARGIN_PX * 2) * CAPTURE_SCALE)
    );
    const primarySearch = Math.floor(BREAK_SEARCH_PX * CAPTURE_SCALE);
    const fallbackSearch = Math.floor(BREAK_SEARCH_FALLBACK_PX * CAPTURE_SCALE);

    const breaks: number[] = [0];
    let cursor = 0;
    while (cursor < contentBottom - 2) {
      const remaining = contentBottom - cursor;
      if (remaining <= usableHeightCanvas) {
        breaks.push(contentBottom);
        break;
      }

      const ideal = cursor + usableHeightCanvas;
      const minY = cursor + Math.floor(usableHeightCanvas * MIN_PAGE_FILL);
      const breakY = findGutterBreakY(profile, ideal, primarySearch, fallbackSearch, minY);
      const next = Math.max(minY, Math.min(contentBottom, breakY));

      if (next <= cursor) {
        breaks.push(contentBottom);
        break;
      }
      // Guard against zero-advance loops
      if (next === breaks[breaks.length - 1]) {
        breaks.push(Math.min(contentBottom, cursor + usableHeightCanvas));
        cursor = breaks[breaks.length - 1];
        continue;
      }
      breaks.push(next);
      cursor = next;
    }

    const pageWidthPx = A4_WIDTH_PX * CAPTURE_SCALE;
    const pageHeightPx = A4_HEIGHT_PX * CAPTURE_SCALE;
    const marginCanvas = PAGE_MARGIN_PX * CAPTURE_SCALE;

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: 'a4',
      compress: true,
    });

    let writtenPages = 0;

    for (let i = 0; i < breaks.length - 1; i += 1) {
      const sourceY = breaks[i];
      const sliceHeight = breaks[i + 1] - sourceY;
      if (sliceHeight <= 2) continue;

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = pageWidthPx;
      pageCanvas.height = pageHeightPx;
      const pageCtx = pageCanvas.getContext('2d');
      if (!pageCtx) {
        return { pageCount: 0, blob: null, fileName: null, error: 'Canvas is unavailable in this browser.' };
      }

      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, pageWidthPx, pageHeightPx);

      const maxDestH = pageHeightPx - marginCanvas * 2;
      const destH = Math.min(sliceHeight, maxDestH);
      const destW = canvas.width;
      const destX = Math.floor((pageWidthPx - destW) / 2);

      pageCtx.drawImage(
        canvas,
        0,
        sourceY,
        canvas.width,
        destH,
        destX,
        marginCanvas,
        destW,
        destH
      );

      if (!pageHasInk(pageCanvas)) continue;

      const imgData = pageCanvas.toDataURL('image/jpeg', 0.92);
      if (writtenPages > 0) pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, 0, A4_WIDTH_PT, A4_HEIGHT_PT);
      writtenPages += 1;
    }

    if (writtenPages === 0) {
      return {
        pageCount: 0,
        blob: null,
        fileName: null,
        error: `Resume preview captured as empty. (canvas ${canvas.width}x${canvas.height}, bottom ${contentBottom})`,
      };
    }

    const safeName = (fileName || 'resume').replace(/[^\w\-]+/g, '_');
    const withExt = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
    const blob = pdf.output('blob');

    return { pageCount: writtenPages, blob, fileName: withExt, error: null };
  } catch (err: any) {
    return {
      pageCount: 0,
      blob: null,
      fileName: null,
      error: err?.message || 'Failed to export resume PDF from preview.',
    };
  } finally {
    host.remove();
  }
}
