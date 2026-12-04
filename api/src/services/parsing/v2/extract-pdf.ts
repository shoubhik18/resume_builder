import type { RawLine } from "./types";

type Item = { str: string; x: number; y: number; w: number; h: number; bold: boolean };

const PAGE_NUMBER = /^(page\s*)?\d+\s*(\/|of)\s*\d+$/i;
const LONE_GLYPH = /^[•●▪■◦○·‣⁃∙►▸➢➤✓✔\uF0B7\uF0A7\uF076\uF0D8\uF0FC\-–—*o§]$/;

function detectGutter(items: Item[], pageW: number): number | null {
  if (items.length < 15) return null;
  const cover = new Uint16Array(Math.ceil(pageW) + 2);
  for (const i of items) {
    for (let x = Math.max(0, Math.floor(i.x)); x <= Math.min(cover.length - 1, Math.ceil(i.x + i.w)); x++) cover[x]++;
  }
  const tol = Math.max(2, Math.floor(items.length * 0.03));
  const lo = Math.floor(pageW * 0.25);
  const hi = Math.ceil(pageW * 0.75);
  let best: { start: number; len: number } | null = null;
  let s = -1;
  for (let x = lo; x <= hi; x++) {
    if (cover[x] <= tol) {
      if (s < 0) s = x;
      const len = x - s + 1;
      if (!best || len > best.len) best = { start: s, len };
    } else s = -1;
  }
  if (!best || best.len < 14) return null;
  const mid = best.start + best.len / 2;
  const left = items.filter((i) => i.x + i.w <= mid).length;
  const right = items.filter((i) => i.x >= mid).length;
  if (left < items.length * 0.2 || right < items.length * 0.2) return null;
  return mid;
}

function groupRows(items: Item[]): Item[][] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Item[][] = [];
  for (const it of sorted) {
    const row = rows[rows.length - 1];
    const tol = Math.max(2, it.h * 0.45);
    if (row && Math.abs(row[0].y - it.y) <= tol) row.push(it);
    else rows.push([it]);
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x));
}

function rowToLine(row: Item[], page: number, colX: number): RawLine | null {
  let text = "";
  let prevEnd = -Infinity;
  for (const it of row) {
    const gap = it.x - prevEnd;
    if (text) {
      if (gap > Math.max(it.h * 3, 24)) text += "\t";
      else if (gap > it.h * 0.15) text += " ";
    }
    text += it.str;
    prevEnd = it.x + it.w;
  }
  text = text.replace(/ {2,}/g, " ").replace(/ ?\t ?/g, "\t").trim();
  if (!text || PAGE_NUMBER.test(text)) return null;

  const main = row.reduce((a, b) => (b.str.length > a.str.length ? b : a));
  const startsWithLoneGlyph = row.length > 1 && LONE_GLYPH.test(row[0].str.trim());
  const x = row[0].x;
  return {
    text,
    bullet: null,
    x,
    textX: startsWithLoneGlyph ? row[1].x : x,
    colX,
    size: main.h,
    bold: main.bold,
    page,
    y: page * 100000 + row[0].y,
    lineHeight: main.h,
  };
}

async function loadPdfjs(): Promise<any> {
  try {
    return await import("pdfjs-dist/legacy/build/pdf.mjs");
  } catch {
    const dynamicImport = new Function("s", "return import(s)") as (s: string) => Promise<any>;
    return dynamicImport("pdfjs-dist/legacy/build/pdf.mjs");
  }
}

export async function extractPdf(buffer: Buffer): Promise<{ rawLines: RawLine[]; links: string[]; pageCount: number }> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
  }).promise;

  const rawLines: RawLine[] = [];
  const links: string[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const boldByFont = new Map<string, boolean>();
    try { await page.getOperatorList(); } catch { /* ignore */ }
    const isBold = (fontKey: string) => {
      if (boldByFont.has(fontKey)) return boldByFont.get(fontKey)!;
      let name = (tc.styles?.[fontKey]?.fontFamily as string) ?? "";
      try { name += " " + (page.commonObjs.get(fontKey)?.name ?? ""); } catch { /* not resolved */ }
      const b = /bold|black|heavy|semibold|demi/i.test(name);
      boldByFont.set(fontKey, b);
      return b;
    };

    const items: Item[] = (tc.items as any[])
      .filter((it) => typeof it.str === "string" && it.str.trim() !== "")
      .map((it) => ({
        str: it.str as string,
        x: it.transform[4],
        y: viewport.height - it.transform[5],
        w: it.width,
        h: Math.abs(it.transform[3]) || it.height || 10,
        bold: isBold(it.fontName),
      }));

    const gutter = detectGutter(items, viewport.width);
    const groups: Item[][] = gutter == null
      ? [items]
      : [items.filter((i) => i.x + i.w / 2 < gutter), items.filter((i) => i.x + i.w / 2 >= gutter)];

    for (const g of groups) {
      if (!g.length) continue;
      const colX = Math.min(...g.map((i) => i.x));
      for (const row of groupRows(g)) {
        const line = rowToLine(row, p, colX);
        if (line) rawLines.push(line);
      }
    }

    try {
      const ann = await page.getAnnotations();
      for (const a of ann) if (a.subtype === "Link" && typeof a.url === "string") links.push(a.url);
    } catch { /* ignore */ }
  }

  return { rawLines, links: [...new Set(links)], pageCount: doc.numPages };
}
