import { CanonicalResume } from "@/services/resume/canonical-resume";
import { ExperienceLevel } from "./four-level-spec";
import { isInternshipLabel, isMeaningfulText } from "./resume-text";

type ProfessionalEntry = CanonicalResume["professional_experience"][number];
type InternshipEntry = CanonicalResume["internship_experience"][number];

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9,
  nov: 10, november: 10, dec: 11, december: 11,
};

export interface ProfessionalYears {
  years: number;
  uniqueMonths: number;
  missingDates: boolean;
  meaningfulCount: number;
  level: ExperienceLevel;
}

export function recommendLevel(uniqueMonths: number): ExperienceLevel {
  if (uniqueMonths <= 0) return "fresher";
  if (uniqueMonths < 24) return "entry";
  if (uniqueMonths < 60) return "experienced";
  return "senior";
}

type MonthPoint = { year: number; month: number };

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function monthPoint(year: number, month: number, day?: number): MonthPoint | null {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return null;
  if (month < 0 || month > 11) return null;
  if (day !== undefined && (day < 1 || day > daysInMonth(year, month))) return null;
  return { year, month };
}

export function parsePoint(token: string): MonthPoint | "present" | null {
  const text = token.trim().replace(/,/g, "");
  if (!text) return null;
  if (/^(present|current|ongoing|now|till date|to date)$/i.test(text)) return "present";

  let match = text.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])$/);
  if (match) return monthPoint(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

  match = text.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])$/);
  if (match) return monthPoint(Number(match[1]), Number(match[2]) - 1);

  match = text.match(/^(0?[1-9]|1[0-2])[-/.](\d{4})$/);
  if (match) return monthPoint(Number(match[2]), Number(match[1]) - 1);

  match = text.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (match && MONTHS[match[1].toLowerCase()] !== undefined) {
    return monthPoint(Number(match[2]), MONTHS[match[1].toLowerCase()]);
  }

  match = text.match(/^(\d{4})\s+([A-Za-z]+)$/);
  if (match && MONTHS[match[2].toLowerCase()] !== undefined) {
    return monthPoint(Number(match[1]), MONTHS[match[2].toLowerCase()]);
  }

  return null;
}

const PRESENT_TOKEN = /^(present|current|ongoing|now|till date|to date)$/i;

export function splitRange(raw: string): [string, string] | null {
  const text = raw.trim();
  const spaced = text.split(/\s*\|\s*|\s+(?:-|–|—|to|until|till)\s+/i);
  if (spaced.length === 2 && spaced[0] && spaced[1]) return [spaced[0], spaced[1]];

  const compact = text.match(/^(.+?(?:19|20)\d{2})\s*[-–—]\s*(.+)$/);
  if (!compact) return null;
  const start = compact[1].trim();
  const end = compact[2].trim();
  if (!start || !end || start === text) return null;
  if (PRESENT_TOKEN.test(end) || /(?:19|20)\d{2}/.test(end)) return [start, end];
  return null;
}

function addInclusiveMonths(start: MonthPoint, end: MonthPoint, into: Set<number>): boolean {
  const first = start.year * 12 + start.month;
  const last = end.year * 12 + end.month;
  if (last < first || last - first > 12 * 60) return false;
  for (let cursor = first; cursor <= last; cursor += 1) into.add(cursor);
  return true;
}

export function isMeaningfulEmployment(entry: {
  job_title?: string | null;
  company?: string | null;
  dates?: string | null;
  description?: string | null;
  responsibilities?: string[] | null;
  achievements?: string[] | null;
  measurable_results?: string[] | null;
  projects?: string[] | null;
  employment_type?: string | null;
}): boolean {
  if (isInternshipLabel(entry.job_title, entry.employment_type)) return false;
  if (isMeaningfulText(entry.job_title) || isMeaningfulText(entry.company) || isMeaningfulText(entry.dates)) return true;
  const bullets = [
    ...(entry.responsibilities || []),
    ...(entry.achievements || []),
    ...(entry.measurable_results || []),
    ...(entry.projects || []),
  ];
  return bullets.some((item) => isMeaningfulText(item)) || isMeaningfulText(entry.description);
}

function collectRowMonths(
  dates: string | null | undefined,
  current: boolean | null | undefined,
  now: Date,
  months: Set<number>
): "counted" | "missing" | "empty" {
  const raw = (dates || "").trim();
  if (!raw && !current) return "empty";

  const range = raw ? splitRange(raw) : null;
  const startToken = range ? range[0] : raw;
  const endToken = range ? range[1] : current ? "Present" : "";
  const start = startToken ? parsePoint(startToken) : null;
  const end = endToken ? parsePoint(endToken) : current ? "present" : null;

  if (!start || start === "present" || !end) return "missing";
  const endPoint = end === "present" ? { year: now.getFullYear(), month: now.getMonth() } : end;
  return addInclusiveMonths(start, endPoint, months) ? "counted" : "missing";
}

export function identifiedInternship(entry: ProfessionalEntry): InternshipEntry | null {
  if (!isInternshipLabel(entry.job_title, entry.employment_type)) return null;
  return {
    company: entry.company || "",
    role: entry.job_title || "",
    dates: entry.dates,
    duration: entry.duration,
    technologies: [...(entry.technologies || [])],
    skills: [],
    responsibilities: [...(entry.responsibilities || [])],
    contribution: null,
    projects: [...(entry.projects || [])],
    achievements: [...(entry.achievements || [])],
    measurable_results: [...(entry.measurable_results || [])],
    description: entry.description,
  };
}

export function scoringExperience(canonical: CanonicalResume): {
  professional: ProfessionalEntry[];
  internships: InternshipEntry[];
} {
  const professional: ProfessionalEntry[] = [];
  const internships = [...(canonical.internship_experience || [])];
  for (const entry of canonical.professional_experience || []) {
    const internship = identifiedInternship(entry);
    if (internship) internships.push(internship);
    else professional.push(entry);
  }
  return { professional, internships };
}

export function calculateProfessionalYears(canonical: CanonicalResume, now = new Date()): ProfessionalYears {
  const months = new Set<number>();
  let missingDates = false;
  let meaningfulCount = 0;

  for (const entry of canonical.professional_experience || []) {
    if (!isMeaningfulEmployment(entry)) continue;
    meaningfulCount += 1;
    const outcome = collectRowMonths(entry.dates, entry.current_status, now, months);
    if (outcome !== "counted") missingDates = true;
  }

  const uniqueMonths = months.size;
  return {
    years: uniqueMonths / 12,
    uniqueMonths,
    missingDates,
    meaningfulCount,
    level: recommendLevel(uniqueMonths),
  };
}
