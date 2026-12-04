import { CanonicalResume } from "@/services/resume/canonical-resume";
import { calculateProfessionalYears, scoringExperience } from "./experience-years";
import { hasDateToken } from "./resume-text";

export interface AtsReadabilityReport {
  hasSelectableText: boolean;
  datedJobsFraction: number;
  datedEducationFraction: number;
  standardSectionCount: number;
  contactComplete: boolean;
  parserConfidence: number | null;
  needsReview: boolean;
}

export function buildAtsReadabilityReport(
  canonical: CanonicalResume,
  opts: { hasSelectableText?: boolean; localConfidence?: number | null } = {},
): AtsReadabilityReport {
  const contact = canonical.contact_information || {};
  const { professional, internships } = scoringExperience(canonical);
  const jobs = [...professional, ...internships];
  const datedJobs = jobs.filter((j) => hasDateToken((j as { dates?: string }).dates)).length;
  const edu = canonical.education || [];
  const datedEdu = edu.filter((e) => hasDateToken(e.start_date) || hasDateToken(e.end_date)).length;
  const sectionKeys = [
    Boolean(canonical.professional_summary?.raw_text),
    jobs.length > 0,
    edu.length > 0,
    (canonical.skills?.normalized?.length ?? 0) > 0,
    (canonical.projects?.length ?? 0) > 0,
  ];
  const meta = canonical.parser_metadata as { localConfidence?: number } | undefined;
  return {
    hasSelectableText: opts.hasSelectableText ?? true,
    datedJobsFraction: jobs.length ? datedJobs / jobs.length : 1,
    datedEducationFraction: edu.length ? datedEdu / edu.length : 1,
    standardSectionCount: sectionKeys.filter(Boolean).length,
    contactComplete: Boolean(contact.email?.value && contact.phone?.value),
    parserConfidence: opts.localConfidence ?? meta?.localConfidence ?? null,
    needsReview: Boolean(canonical.needsReview),
  };
}