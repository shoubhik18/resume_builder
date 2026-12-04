export type PartialDate = { year: number; month: number | null };
export type DateRange = { start: PartialDate | null; end: PartialDate | null; isCurrent: boolean; text: string };

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = `(?:\\b${MONTH}\\.?\\s*,?\\s*\\d{4}\\b|\\b\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{4}\\b|\\b\\d{1,2}[\\/.\\-]\\d{4}\\b|\\b\\d{4}\\b)`;
const PRESENT = "(?:present|current|now|till date|to date|ongoing|today)";
const RANGE = new RegExp(`(${DATE})[\\])]?\\s*(?:-|–|—|\\||to|until|till)\\s*[\\[(]?(${DATE}|${PRESENT})`, "i");
const SINGLE = new RegExp(`(${DATE})`, "i");

export function parseDatePart(s: string): PartialDate | null {
  const y = s.match(/\b(\d{4})\b/);
  if (!y) return null;
  const year = Number(y[1]);
  const mName = s.match(new RegExp(`\\b${MONTH}`, "i"));
  if (mName) return { year, month: MONTHS.indexOf(mName[0].slice(0, 3).toLowerCase()) + 1 };
  const dayMonth = s.match(/^\s*\d{1,2}[\/.\-](\d{1,2})[\/.\-]\d{4}/);
  if (dayMonth) return { year, month: Math.min(12, Math.max(1, Number(dayMonth[1]))) };
  const mNum = s.match(/^\s*(\d{1,2})[\/.\-]\d{4}/);
  return { year, month: mNum ? Math.min(12, Number(mNum[1])) : null };
}

export function findDateRange(text: string): DateRange | null {
  const r = text.match(RANGE);
  if (r) {
    const current = new RegExp(`^${PRESENT}$`, "i").test(r[2].trim());
    return { start: parseDatePart(r[1]), end: current ? null : parseDatePart(r[2]), isCurrent: current, text: r[0] };
  }
  const s = text.match(SINGLE);
  return s ? { start: null, end: parseDatePart(s[1]), isCurrent: false, text: s[0] } : null;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = (d: PartialDate) => (d.month ? `${MONTH_LABELS[d.month - 1]} ${d.year}` : String(d.year));

/** "Jan 2025 - Jan 2026" or "Jan 2026 - Present", whatever separator the resume used. */
export function formatDateRange(r: DateRange | null): string | null {
  if (!r) return null;
  if (!r.start) return r.end ? dateLabel(r.end) : r.text;
  return `${dateLabel(r.start)} - ${r.isCurrent ? "Present" : r.end ? dateLabel(r.end) : ""}`.trim();
}

/** Split on , ; | • but not inside (), [] or {} so "React (Redux, RTK)" stays one token. */
export function splitTopLevel(s: string, seps = ",;|•"): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && seps.includes(ch)) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim().replace(/^and\s+/i, "")).filter(Boolean);
}

export const clean = (s: string) => s.replace(/\t+/g, " ").replace(/\s+/g, " ").trim();
export const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
