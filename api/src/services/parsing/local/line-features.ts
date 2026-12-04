import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import { ACTION_VERB_RE, COMPANY_RE, DEGREE_RE, INSTITUTION_RE, ROLE_RE, TECH_LABEL_RE, matchSectionKeyword } from "./keywords";

export const LINE_LABELS = ["heading", "contact", "summary", "entry_header", "bullet", "tech", "skill", "other"] as const;
export type LineLabel = (typeof LINE_LABELS)[number];

export const HASH_BUCKETS = 256;
const BASE_FEATURES = 34;
export const FEATURE_DIM = BASE_FEATURES + HASH_BUCKETS;

const b = (v: boolean) => (v ? 1 : 0);
const cap = (v: number, max: number) => Math.min(v, max) / max;

function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function gap(a: ExtractedLine | undefined, c: ExtractedLine | undefined): number {
  if (!a || !c || a.page !== c.page) return 1;
  return cap(Math.max(0, (c.y - a.y) / Math.max(a.lineHeight, 1)), 4);
}

/** One fixed-length vector per line. The export script and the Node model use this same function. */
export function lineFeatures(lines: ExtractedLine[], i: number): number[] {
  const l = lines[i];
  const prev = lines[i - 1];
  const next = lines[i + 1];
  const text = l.text.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const digits = (text.match(/\d/g) ?? []).length;
  const base = [
    b(l.bullet), b(l.bold), b(l.caps), b(l.sizeRel > 0), b(l.sizeRel < 0), cap(l.indentLevel, 3),
    cap(words.length, 30), cap(text.length, 200), b(Boolean(findDateRange(text))),
    b(/@/.test(text)), b(/\+?\d[\d\s().-]{8,}\d/.test(text)), b(/https?:|www\.|linkedin|github/i.test(text)),
    text.length ? digits / text.length : 0, b(ACTION_VERB_RE.test(text)), b(/[.!?]$/.test(text)),
    b(ROLE_RE.test(text)), b(COMPANY_RE.test(text)), b(DEGREE_RE.test(text)), b(INSTITUTION_RE.test(text)),
    b(TECH_LABEL_RE.test(text)), b(Boolean(matchSectionKeyword(text))), b(/^[^:]{2,40}:\s*\S/.test(text)),
    lines.length ? i / lines.length : 0, cap(l.page, 5), gap(prev, l), gap(l, next),
    b(Boolean(prev?.bullet)), b(Boolean(next?.bullet)), b(Boolean(prev && matchSectionKeyword(prev.text))),
    b(Boolean(prev?.bold)), b(Boolean(next?.bold)), b(text.includes("\t")), b(/,/.test(text)), b(/^[A-Z]/.test(text)),
  ];
  const hashed = new Array<number>(HASH_BUCKETS).fill(0);
  for (const w of words.map((x) => x.toLowerCase().replace(/[^a-z0-9+#.]/g, "")).filter(Boolean)) {
    hashed[fnv(w) % HASH_BUCKETS] += 1;
  }
  const norm = Math.sqrt(hashed.reduce((s, v) => s + v * v, 0)) || 1;
  return [...base, ...hashed.map((v) => v / norm)];
}
