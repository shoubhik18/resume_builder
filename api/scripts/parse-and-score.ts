import fs from "node:fs";
import path from "node:path";
import { parseResumeV2 } from "../src/services/parsing/v2/parse-resume-v2";
import { v2ToCanonical } from "../src/services/parsing/v2/adapter";
import { calculateProfessionalYears } from "../src/services/ats/experience-years";
import { scoreCanonicalResume } from "../src/services/ats/canonical-ats-scorer";

/** Local parse, canonical resume, experience level, and official ATS score for one file, with no AI. */
async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: tsx scripts/parse-and-score.ts <resume.pdf|resume.docx>");
  const kind = path.extname(file).slice(1).toLowerCase() as "pdf" | "docx";
  const parsed = await parseResumeV2(fs.readFileSync(file), kind, { aiReview: false });
  if (!parsed) throw new Error("parser returned null");
  const canonical = v2ToCanonical(parsed);
  const years = calculateProfessionalYears(canonical);
  const ats = scoreCanonicalResume(canonical) as unknown as Record<string, unknown>;
  console.log(JSON.stringify({
    parser: parsed.meta.parser,
    localConfidence: parsed.meta.localConfidence,
    localReasons: parsed.meta.localReasons,
    jobs: canonical.professional_experience.map((j) => ({ title: j.job_title, company: j.company, dates: j.dates, current: j.current_status, bullets: j.responsibilities.length })),
    internships: canonical.internship_experience.map((j) => ({ role: j.role, company: j.company, dates: j.dates, bullets: j.responsibilities.length })),
    projects: canonical.projects.map((p) => ({ name: p.name, organization: p.organization, technologies: p.technologies, bullets: p.bullet_points.length })),
    education: canonical.education.map((e) => ({ institution: e.institution, degree: e.degree, field: e.field_of_study, year: e.graduation_year })),
    skills: canonical.skills.normalized.length,
    unmatched: parsed.unmatchedText,
    otherSection: parsed.customSections.find((s) => s.title === "Other")?.items ?? [],
    years: { months: years.uniqueMonths, years: Number(years.years.toFixed(2)), level: years.level, missingDates: years.missingDates },
    ats: { score: ats.overallScore ?? ats.score },
  }, null, 2));
}

main();
