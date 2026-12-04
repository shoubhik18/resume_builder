import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import { ACTION_VERB_RE, INDIA_CITY_RE, ROLE_RE, matchSectionKeyword } from "./keywords";

export type ContactResult = { fullName: string | null; location: string | null; contactLineIds: number[]; rest: ExtractedLine[] };

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\+?\d[\d\s().-]{8,}\d/;
const LINK = /https?:\/\/|www\.|linkedin\.com|github\.com|\.(?:com|in|io|dev|me)\b/i;
const SPLIT = /\s*(?:\||\t|•|·|◦|\u2022|\s{2,})\s*/;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

function nameScore(l: ExtractedLine, index: number): { score: number; name: string } {
  let name = l.text.split(SPLIT)[0].replace(/[,;]+$/, "").trim();
  if (ROLE_RE.test(name)) name = leadingName(name) ?? name;
  const w = words(name);
  if (!name || EMAIL.test(l.text.split(SPLIT)[0]) || /\d|https?:|www\./i.test(name)) return { score: -99, name };
  let score = 0;
  if (w.length >= 2 && w.length <= 4) score += 2;
  else if (w.length === 1 || w.length === 5) score += 0;
  else score -= 4;
  if (/^[A-Za-z][A-Za-z.' -]*$/.test(name)) score += 2;
  if (l.sizeRel > 0) score += 3;
  if (l.bold) score += 1;
  if (l.caps || w.every((x) => /^[A-Z]/.test(x))) score += 1;
  if (index === 0) score += 3;
  else if (index === 1) score += 1;
  if (ROLE_RE.test(name)) score -= 3;
  if (matchSectionKeyword(name)) score -= 6;
  if (ACTION_VERB_RE.test(name) || /[.!?]$/.test(name)) score -= 3;
  return { score, name };
}

function hasPhone(text: string): boolean {
  const range = findDateRange(text);
  const body = range ? text.replace(range.text, " ") : text;
  return (body.match(new RegExp(PHONE.source, "g")) ?? []).some((m) => {
    const digits = m.replace(/\D/g, "").length;
    return digits >= 10 && digits <= 13;
  });
}

export function isContactLine(text: string): boolean {
  return EMAIL.test(text) || hasPhone(text) || LINK.test(text);
}

const TOKEN_NOISE = new RegExp(`${EMAIL.source}|https?:\\/\\/\\S+|www\\.\\S+|\\S+\\.(?:com|in|io|dev|me)\\/\\S*|\\+?\\d[\\d\\s().-]{8,}\\d|\\[|\\]`, "gi");

function locationIn(text: string): string | null {
  for (const raw of text.split(SPLIT)) {
    const part = raw
      .replace(TOKEN_NOISE, " ")
      .replace(/^(?:location|address)\s*[:\-]\s*/i, "")
      .replace(/^[^\p{L}]+/u, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!part || /[@\d]|https?:|www\./i.test(part) || words(part).length > 5) continue;
    if (INDIA_CITY_RE.test(part) || /^[A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?,\s*[A-Z][a-zA-Z ]+$/.test(part)) return part;
  }
  return null;
}

const ROLE_PREFIX = /^(?:software|senior|sr\.?|junior|jr\.?|lead|principal|staff|associate|full|stack|backend|back-end|frontend|front-end|web|data|cloud|devops|ai|ml|java|python|mern|mean)$/i;

/** "Rajkumar Malyala AI/ML Engineer — Generative AI" → "Rajkumar Malyala". */
function leadingName(text: string): string | null {
  const head = text.split(/\s[–—|-]\s|\s{2,}|\t/)[0].trim();
  const out: string[] = [];
  for (const w of head.split(/\s+/)) {
    if (!/^[A-Z][A-Za-z.'-]*$/.test(w) || ROLE_RE.test(w) || ROLE_PREFIX.test(w) || out.length === 4) break;
    out.push(w);
  }
  return out.length >= 2 ? out.join(" ") : null;
}

/** Reads the block above the first section: the name, contact lines, and a short headline. */
export function readContact(profile: ExtractedLine[]): ContactResult {
  const contactLineIds: number[] = [];
  let fullName: string | null = null;
  let location: string | null = null;

  let best: { line: ExtractedLine; score: number; name: string } | null = null;
  profile.slice(0, 6).forEach((l, i) => {
    const s = nameScore(l, i);
    if (s.score >= 3 && (!best || s.score > best.score)) best = { line: l, ...s };
  });
  if (!best && profile[0]) {
    const name = leadingName(profile[0].text);
    if (name && !matchSectionKeyword(name)) best = { line: profile[0], score: 3, name };
  }
  const nameLine = (best as { line: ExtractedLine; name: string } | null);
  if (nameLine) {
    fullName = nameLine.name;
    contactLineIds.push(nameLine.line.id);
  }

  const rest: ExtractedLine[] = [];
  for (const l of profile) {
    if (nameLine && l.id === nameLine.line.id) {
      location ??= locationIn(l.text.split(SPLIT).slice(1).join(" | "));
      continue;
    }
    const text = l.text.trim();
    const realWords = words(text).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    const short = realWords <= 8 && !l.bullet;
    const nearTop = nameLine ? l.id <= nameLine.line.id + 3 : l.id <= 3;
    const pipedTitles = text.includes("|") && realWords <= 16;
    const headline = nearTop && (short || pipedTitles) && !l.bullet && ROLE_RE.test(text) && !ACTION_VERB_RE.test(text) && !/[.!?]$/.test(text) && !/\b(at|@)\b/.test(text) && !/\d{4}/.test(text);
    const contactLine = isContactLine(text);
    const loc = short || contactLine ? locationIn(text) : null;
    if (contactLine || headline || (loc && nearTop)) {
      contactLineIds.push(l.id);
      location ??= loc;
      continue;
    }
    rest.push(l);
  }
  contactLineIds.sort((a, b) => a - b);
  return { fullName, location, contactLineIds, rest };
}
