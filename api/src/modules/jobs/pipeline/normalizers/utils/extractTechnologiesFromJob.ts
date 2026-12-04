import type { CanonicalJob } from "../../schemas/canonicalJob.schema.js";

import {
  TECHNOLOGY_ALIASES,
  type TechnologyCanonicalName,
} from "../../../resumes/constants/technology-aliases.js";

import {
  AMBIGUOUS_ALIAS_WORDS,
  DISABLED_JOB_ALIASES,
} from "./ambiguousTechnologyAliases.js";

/* ============================================================================
 * Matchers — compiled once at module load.
 * ==========================================================================*/

interface AliasMatcher {
  canonical: TechnologyCanonicalName;
  pattern: RegExp;
  /** Titlecase matches at a sentence/bullet start need list-like context. */
  guardSentenceStart: boolean;
}

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Unambiguous aliases: case-insensitive; "-" is a boundary ("Kubernetes-based").
const LOOSE_BEFORE = "(?<![A-Za-z0-9_])";
const LOOSE_AFTER = "(?![A-Za-z0-9_])";

// Ambiguous aliases: joining characters are NOT boundaries, so "go-to-market",
// "R&D", "C-level", "C++" and "C#" never yield Go, R or C.
const STRICT_BEFORE = "(?<![A-Za-z0-9_\\-&'’@#.+])";
const STRICT_AFTER = "(?![A-Za-z0-9_\\-&'’@#+])";

function isAmbiguous(alias: string): boolean {
  return /^[a-z]{1,3}$/.test(alias) || AMBIGUOUS_ALIAS_WORDS.has(alias);
}

/** The casings an ambiguous alias may appear in: ALL CAPS, and product casing. */
function allowedForms(alias: string, canonical: string): string[] {
  const forms = new Set([alias.toUpperCase()]);

  const prefix = canonical.slice(0, alias.length);
  const nextChar = canonical.charAt(alias.length);

  if (prefix.toLowerCase() === alias && !/[A-Za-z0-9]/.test(nextChar)) {
    forms.add(prefix);
  }

  return [...forms];
}

function buildMatcher(alias: string, canonical: TechnologyCanonicalName): AliasMatcher {
  if (!isAmbiguous(alias)) {
    return {
      canonical,
      pattern: new RegExp(`${LOOSE_BEFORE}${escapeRegExp(alias)}${LOOSE_AFTER}`, "gi"),
      guardSentenceStart: false,
    };
  }

  const forms = allowedForms(alias, canonical).map(escapeRegExp).join("|");

  return {
    canonical,
    pattern: new RegExp(`${STRICT_BEFORE}(?:${forms})${STRICT_AFTER}`, "g"),
    guardSentenceStart: alias.length > 1,
  };
}

const MATCHERS: readonly AliasMatcher[] = (
  Object.entries(TECHNOLOGY_ALIASES) as [string, TechnologyCanonicalName][]
)
  .filter(([alias]) => !DISABLED_JOB_ALIASES.has(alias))
  .map(([alias, canonical]) => buildMatcher(alias, canonical));

/* ============================================================================
 * Matching
 * ==========================================================================*/

interface Match {
  start: number;
  end: number;
  canonical: TechnologyCanonicalName;
}

const isTitlecase = (word: string) => /^[A-Z][a-z]/.test(word);

/** True when `index` starts a sentence or bullet within `line`. */
function atSentenceStart(line: string, index: number): boolean {
  const before = line.slice(0, index);

  return /^\s*(?:[-•*▪●◦]\s*)?$/.test(before) || /[.!?]["')\]]?\s+$/.test(before);
}

/** At a sentence start, a real technology reads like a list item. */
function readsLikeListItem(line: string, end: number): boolean {
  return /^\s*(?:$|[,/;:)]|\.(?:\s|$))/.test(line.slice(end));
}

function matchLine(line: string): Match[] {
  const matches: Match[] = [];

  for (const { canonical, pattern, guardSentenceStart } of MATCHERS) {
    pattern.lastIndex = 0;

    for (let m = pattern.exec(line); m !== null; m = pattern.exec(line)) {
      const start = m.index;
      const end = start + m[0].length;

      if (
        guardSentenceStart &&
        isTitlecase(m[0]) &&
        atSentenceStart(line, start) &&
        !readsLikeListItem(line, end)
      ) {
        continue;
      }

      matches.push({ start, end, canonical });
    }
  }

  // Longest match wins: "C++" beats "C", "Spring Boot" beats "Spring",
  // "Node.js" beats "Node" and "JS".
  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const kept: Match[] = [];
  let coveredUntil = -1;

  for (const match of matches) {
    if (match.start >= coveredUntil) {
      kept.push(match);
      coveredUntil = match.end;
    }
  }

  return kept;
}

/** Every text field of the job, one line per bullet or paragraph line. */
function searchableLines(job: CanonicalJob): string[] {
  const { requirements, responsibilities } = job;

  const fields = [
    job.job.title,
    // The full description when present; the summary is only a prefix of it.
    job.job.description || job.job.summary,
    requirements.minimumEducation,
    requirements.preferredEducation,
    ...requirements.requiredExperience,
    ...requirements.preferredExperience,
    ...requirements.certifications,
    ...requirements.languages,
    ...requirements.domainKnowledge,
    ...responsibilities.primary,
    ...responsibilities.secondary,
    ...responsibilities.leadership,
    ...responsibilities.communication,
    ...responsibilities.other,
  ];

  return fields
    .flatMap((field) => (field ?? "").split(/\r?\n/))
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
}

/**
 * Extracts known technologies from a CanonicalJob as canonical names
 * (unique, alphabetically sorted).
 *
 * Ambiguous aliases (short or common-English) only match in product casing
 * with strict boundaries; see ambiguousTechnologyAliases.ts.
 */
export function extractTechnologiesFromJob(
  job: CanonicalJob,
): TechnologyCanonicalName[] {
  const found = new Set<TechnologyCanonicalName>();

  for (const line of searchableLines(job)) {
    for (const match of matchLine(line)) {
      found.add(match.canonical);
    }
  }

  return [...found].sort((a, b) => a.localeCompare(b));
}
