import type { CanonicalResume } from "../resumes/schemas/canonicalResume.schema.js";
import { technicalSkills } from "../recommendation/scoring.js";

import { queryPlanHash } from "./fingerprint.js";
import type { IndiaQueryPlan, IndiaSearchQuery } from "./types.js";
import { guessCityFromResume } from "./indiaLocations.js";

const MAX_VARIANTS = 4;

function primaryTitle(resume: CanonicalResume): string {
  const latest = resume.experience[0]?.jobTitle?.trim();
  if (latest) return latest;
  const summary = resume.summary?.slice(0, 80).trim();
  if (summary) return summary.split(/[,.]/)[0]?.trim() || "software engineer";
  return "software engineer";
}

function skillQuery(resume: CanonicalResume): string | null {
  const skills = technicalSkills(resume.skills, [
    ...resume.projects.flatMap((p) => p.technologies),
    ...resume.experience.flatMap((e) => e.technologies),
  ]);
  const top = skills.slice(0, 3);
  if (top.length === 0) return null;
  return top.join(" ");
}

/**
 * Builds 2–4 search variants for India aggregators from a confirmed resume snapshot.
 */
export function buildIndiaQueryPlan(resume: CanonicalResume): IndiaQueryPlan {
  const title = primaryTitle(resume);
  const city = guessCityFromResume(resume);
  const skillPhrase = skillQuery(resume);

  const variants: IndiaSearchQuery[] = [];

  variants.push({ what: title, where: city });

  if (skillPhrase && skillPhrase !== title) {
    variants.push({ what: `${title} ${skillPhrase}`, where: city });
  }

  const level = resume.experience.length <= 1 ? "fresher" : resume.experience.length <= 3 ? "entry level" : "";
  if (level) {
    variants.push({ what: `${level} ${title}`, where: city });
  }

  variants.push({ what: title, where: city, remote: true });

  const unique: IndiaSearchQuery[] = [];
  const seen = new Set<string>();
  for (const v of variants) {
    if (unique.length >= MAX_VARIANTS) break;
    const key = `${v.what}|${v.where}|${v.remote ? "r" : ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(v);
  }

  const hash = queryPlanHash(unique.map((v) => `${v.what}::${v.where}::${v.remote ? "remote" : "onsite"}`));
  return { queryHash: hash, variants: unique };
}