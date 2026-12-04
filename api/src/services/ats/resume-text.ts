const PLACEHOLDER = /^(n\/a|na|none|null|not provided|not mentioned|tbd|todo|placeholder|xxx|company|institution|degree|project|certification|professional role|role title)$/i;

export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function isMeaningfulText(value: unknown): boolean {
  const text = cleanText(value);
  if (!text) return false;
  return !PLACEHOLDER.test(text);
}

export function isEmail(value: unknown): boolean {
  const text = cleanText(value);
  return isMeaningfulText(text) && text.includes("@");
}

export function isPhone(value: unknown): boolean {
  const digits = cleanText(value).replace(/\D/g, "");
  return digits.length >= 7;
}

export function wordCount(value: unknown): number {
  const text = cleanText(value);
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

export function bulletCount(items: unknown, fallbackText?: unknown): number {
  const list = Array.isArray(items) ? items.filter((item) => isMeaningfulText(item)) : [];
  if (list.length > 0) return list.length;
  const text = cleanText(fallbackText);
  if (!isMeaningfulText(text)) return 0;
  const lines = text
    .split(/\n+|•|·/)
    .map((line) => line.replace(/^\s*[-*]\s+/, "").trim())
    .filter((line) => isMeaningfulText(line));
  return Math.max(lines.length, 1);
}

export function hasDateToken(value: unknown): boolean {
  const text = cleanText(value);
  if (!isMeaningfulText(text)) return false;
  return /\b(19|20)\d{2}\b/.test(text) || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text);
}

export function hasUrlOrDetail(value: unknown): boolean {
  const text = cleanText(value);
  if (!isMeaningfulText(text)) return false;
  return /https?:\/\//i.test(text) || /\s[|:-]\s/.test(text);
}

const INTERNSHIP_PATTERN = /\bintern(ship)?\b/i;

export function isInternshipLabel(title: unknown, employmentType?: unknown): boolean {
  if (/\bfull[\s-]?time\b/i.test(cleanText(title))) return false;
  return INTERNSHIP_PATTERN.test(`${cleanText(title)} ${cleanText(employmentType)}`);
}
