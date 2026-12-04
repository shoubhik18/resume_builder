import type { ExtractedLine, RawLine } from "./types";

const GLYPH = "•●▪■◦○·‣⁃∙►▸➢➤➣➔✓✔❖◆◇♦✦★⮚❑☐⇒→\uF0B7\uF0A7\uF076\uF0D8\uF0FC";
const STRONG_BULLET = new RegExp(`^\\s*[${GLYPH}]\\s*`);
const WEAK_BULLET = /^\s*(?:[-–—*]|o|§)\s+(?=\S)/;

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

type Stage = RawLine & { bulletFlag: boolean };

function joinWrapped(a: string, b: string): string {
  if (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b)) return a + b;
  return a + " " + b;
}

function canContinue(prev: Stage, cur: Stage): boolean {
  if (cur.bulletFlag) return false;
  if (cur.page !== prev.page) return false;
  const gap = (cur.y - prev.y) / Math.max(prev.lineHeight, 1);
  if (gap <= 0 || gap > 1.75) return false;
  if (Math.abs(cur.size - prev.size) > 0.8) return false;
  if (cur.bold !== prev.bold) return false;
  if (cur.text.includes("\t") || prev.text.includes("\t")) return false;

  if (prev.bulletFlag) {
    if (cur.x >= prev.textX - 3 && cur.x <= prev.textX + 15) return true;
    // Some builders wrap under the bullet mark instead of under the text; only a lowercase start is safe to join there.
    return cur.x >= prev.x - 3 && cur.x < prev.textX - 3 && /^[a-z(]/.test(cur.text) && !/[.!?]$/.test(prev.text);
  }
  const startsLower = /^[a-z(]/.test(cur.text);
  const prevTerminal = /[.!?;:]$/.test(prev.text);
  return startsLower && !prevTerminal && Math.abs(cur.x - prev.x) <= 3;
}

export function normalizeLines(raw: RawLine[], source: "pdf" | "docx"): ExtractedLine[] {
  const staged: Stage[] = [];
  for (const r of raw) {
    let text = r.text.trim();
    let bulletFlag = r.bullet === true;
    let textX = r.textX;
    if (r.bullet == null) {
      const m = text.match(STRONG_BULLET) ?? text.match(WEAK_BULLET);
      if (m) {
        bulletFlag = true;
        text = text.slice(m[0].length).trim();
        if (textX <= r.x + 0.5) textX = r.x + r.size;
      }
    }
    if (!text) continue;
    staged.push({ ...r, text, textX, bulletFlag });
  }

  const merged: Stage[] = [];
  for (const cur of staged) {
    const prev = merged[merged.length - 1];
    if (source === "pdf" && prev && canContinue(prev, cur)) {
      prev.text = joinWrapped(prev.text, cur.text);
      prev.y = cur.y;
      continue;
    }
    merged.push({ ...cur });
  }

  const body = median(merged.map((l) => l.size));
  return merged.map((l, id) => {
    const letters = l.text.replace(/[^A-Za-z]/g, "");
    const caps = letters.length >= 3 && letters === letters.toUpperCase() && l.text.length <= 60;
    const ratio = body ? l.size / body : 1;
    return {
      id,
      text: l.text,
      bullet: l.bulletFlag,
      bold: l.bold,
      caps,
      sizeRel: (ratio > 1.12 ? 1 : ratio < 0.9 ? -1 : 0) as -1 | 0 | 1,
      indentLevel: Math.max(0, Math.round((l.x - l.colX) / 14)),
      x: l.x,
      textX: l.textX,
      size: l.size,
      page: l.page,
      y: l.y,
      lineHeight: l.lineHeight,
    };
  });
}

export function formatLinesForPrompt(lines: ExtractedLine[]): string {
  return lines
    .map((l) => {
      const f: string[] = [];
      if (l.bullet) f.push("•");
      if (l.bold) f.push("B");
      if (l.caps) f.push("CAPS");
      if (l.sizeRel > 0) f.push("BIG");
      if (l.indentLevel > 0) f.push(`I${l.indentLevel}`);
      return `[${l.id}${f.length ? "|" + f.join(",") : ""}] ${l.text}`;
    })
    .join("\n");
}
