/**
 * Provider-agnostic pay-range parsing.
 *
 * Rules:
 *  - A range needs a currency marker (symbol or ISO code) or a stated period;
 *    "2020 - 2024" or "18 - 25 years" are not salaries.
 *  - Never assume: a bare "$" or "¥" leaves currency undefined, and a range
 *    with no stated period leaves period undefined.
 *  - Every range is returned in posting order; the caller picks one.
 */

export type SalaryPeriod = "Hourly" | "Monthly" | "Yearly";

export interface SalaryRange {
  region?: string;
  currency?: string;
  min: number;
  max: number;
  period?: SalaryPeriod;
}

export interface ParsedCompensation {
  ranges: SalaryRange[];
  bonus: boolean;
  equity: boolean;
}

const ISO_CODES = "USD|EUR|GBP|INR|CAD|AUD|NZD|SGD|HKD|PLN|JPY|CNY|CHF|SEK|NOK|DKK|CZK|ILS|BRL|MXN|ZAR|KRW|TWD|AED";

// Longest symbols first so "CA$" is not read as "$".
const SYMBOLS = "US\\$|CA\\$|AU\\$|NZ\\$|HK\\$|C\\$|A\\$|S\\$|\\$|£|€|₹|¥|zł";

const SYMBOL_CURRENCY: Record<string, string | undefined> = {
  "US$": "USD",
  "CA$": "CAD",
  "C$": "CAD",
  "AU$": "AUD",
  "A$": "AUD",
  "NZ$": "NZD",
  "HK$": "HKD",
  "S$": "SGD",
  "£": "GBP",
  "€": "EUR",
  "₹": "INR",
  "zł": "PLN",
  // "$" and "¥" are shared by several currencies: deliberately unknown.
};

// comma groups (incl. Indian 2-digit groups) | dot thousands | plain decimal
const NUMBER = "\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d{1,2})?|\\d{1,3}(?:\\.\\d{3})+|\\d+(?:\\.\\d{1,2})?";

const amount = (n: number) =>
  `(?:(?<iso${n}>${ISO_CODES})\\s?)?(?<sym${n}>${SYMBOLS})?\\s?(?<num${n}>${NUMBER})(?<suf${n}>[kKmM])?(?![\\d%])(?!\\s*%)`;

const RANGE = new RegExp(
  `${amount(1)}\\s*(?:-|–|—|\\bto\\b)\\s*${amount(2)}(?:\\s*\\(?(?<code>${ISO_CODES})\\)?)?`,
  "g",
);

const PERIOD_AFTER =
  /^\s*(?:\/|\bper\b|\ban?\b|\beach\b)?\s*(hr|hour|yr|year|annum|month|mo)\b|^\s*(hourly|annually|yearly|monthly)\b/i;

function toPeriod(word: string | undefined): SalaryPeriod | undefined {
  if (!word) return undefined;

  const w = word.toLowerCase();

  if (w.startsWith("h")) return "Hourly";
  if (w.startsWith("mo")) return "Monthly";
  return "Yearly";
}

function toNumber(raw: string, suffix: string | undefined): number {
  const digits = /^\d{1,3}(?:\.\d{3})+$/.test(raw)
    ? raw.replace(/\./g, "")
    : raw.replace(/,/g, "");

  const value = Number.parseFloat(digits);
  const multiplier = suffix?.toLowerCase() === "k" ? 1_000 : suffix?.toLowerCase() === "m" ? 1_000_000 : 1;

  return value * multiplier;
}

function currencyOf(groups: Record<string, string | undefined>): string | undefined {
  return (
    groups.code ??
    groups.iso1 ??
    groups.iso2 ??
    SYMBOL_CURRENCY[groups.sym1 ?? ""] ??
    SYMBOL_CURRENCY[groups.sym2 ?? ""]
  );
}

/** "US: $1 - $2" -> "US"; "Ireland: €1 - €2" -> "Ireland". */
function regionBefore(line: string, index: number): string | undefined {
  const match = line.slice(0, index).match(/(?:^|[.;]\s+)([A-Z][A-Za-z .'-]{0,40}?):\s*$/);

  return match?.[1]?.trim();
}

function parseLine(line: string): SalaryRange[] {
  const ranges: SalaryRange[] = [];

  RANGE.lastIndex = 0;

  for (let m = RANGE.exec(line); m !== null; m = RANGE.exec(line)) {
    const g = (m.groups ?? {}) as Record<string, string | undefined>;

    const after = line.slice(m.index + m[0].length);
    const periodMatch = after.match(PERIOD_AFTER);
    const period = toPeriod(periodMatch?.[1] ?? periodMatch?.[2]);

    const hasCurrencyMarker = Boolean(g.code ?? g.iso1 ?? g.iso2 ?? g.sym1 ?? g.sym2);

    if (!hasCurrencyMarker && !period) {
      continue;
    }

    // "$120-150k": a suffix on the upper bound applies to the lower bound too.
    const suffix1 = g.suf1 ?? (g.suf2 && !g.suf1 ? g.suf2 : undefined);

    const range: SalaryRange = {
      min: toNumber(g.num1 ?? "", suffix1),
      max: toNumber(g.num2 ?? "", g.suf2),
    };

    const region = regionBefore(line, m.index);
    const currency = currencyOf(g);

    if (region) range.region = region;
    if (currency) range.currency = currency;
    if (period) range.period = period;

    ranges.push(range);
  }

  return ranges;
}

/**
 * Finds every pay range in `text`, plus whether a pay line mentions a bonus
 * or equity. Bonus/equity are read only from lines that state a range, so
 * boilerplate ("Equity is granted by Alphabet Inc.") does not count.
 */
export function parseCompensation(text: string): ParsedCompensation {
  const result: ParsedCompensation = { ranges: [], bonus: false, equity: false };

  for (const line of text.split(/\r?\n/)) {
    const ranges = parseLine(line);

    if (ranges.length === 0) continue;

    result.ranges.push(...ranges);
    result.bonus ||= /\bbonus\b/i.test(line);
    result.equity ||= /\bequity\b/i.test(line);
  }

  return result;
}
