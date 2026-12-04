import fs from "node:fs";
import path from "node:path";
import { extractDocument } from "../src/services/parsing/v2/extract";
import { formatLinesForPrompt } from "../src/services/parsing/v2/normalize-lines";
import { parseResumeV2 } from "../src/services/parsing/v2/parse-resume-v2";
import { v2ToCanonical } from "../src/services/parsing/v2/adapter";
import { calculateProfessionalYears } from "../src/services/ats/experience-years";

/**
 * Parses every resume in a folder with the local engine only and writes, per file, the extracted lines
 * and a compact summary of the parse, for side-by-side review.
 * usage: tsx scripts/review-resumes.ts <dir> <outDir>
 */
async function main() {
  const [dir, outDir] = process.argv.slice(2);
  if (!dir || !outDir) throw new Error("usage: tsx scripts/review-resumes.ts <dir> <outDir>");
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(dir).filter((x) => /\.(pdf|docx)$/i.test(x)).sort()) {
    const kind = path.extname(f).slice(1).toLowerCase() as "pdf" | "docx";
    const bytes = fs.readFileSync(path.join(dir, f));
    const base = path.join(outDir, f.replace(/\.(pdf|docx)$/i, ""));
    try {
      const doc = await extractDocument(bytes, kind);
      fs.writeFileSync(`${base}.lines.txt`, formatLinesForPrompt(doc.lines));
      const parsed = await parseResumeV2(bytes, kind, { aiReview: false });
      if (!parsed) { console.log(`NULL ${f}`); continue; }
      const c = v2ToCanonical(parsed);
      const years = calculateProfessionalYears(c);
      const summary = {
        file: f,
        lines: doc.lines.length,
        confidence: parsed.meta.localConfidence,
        reasons: parsed.meta.localReasons,
        name: c.contact_information.full_name?.value ?? null,
        email: c.contact_information.email?.value ?? null,
        phone: c.contact_information.phone?.value ?? null,
        location: c.contact_information.location?.value ?? null,
        summary: (parsed.summary ?? "").slice(0, 80),
        jobs: parsed.experience.map((e) => `${e.employmentType === "internship" ? "[intern] " : ""}${e.title} @ ${e.company} | ${e.dates?.text ?? "NO DATE"} | loc=${e.location ?? "-"} | ${e.bullets.length} bullets | src=${e.sourceLineIds.join(",")}`),
        projects: parsed.projects.map((p) => `${p.name} | org=${p.organization ?? "-"} | ${p.dates?.text ?? "-"} | tech=${p.technologies.join(", ")} | ${p.bullets.length} bullets | src=${p.sourceLineIds.join(",")}`),
        education: parsed.education.map((e) => `${e.degree} | ${e.fieldOfStudy} | ${e.institution} | ${e.dates?.text ?? "-"} | gpa=${e.gpa ?? "-"} | ${e.bullets.length} bullets | src=${e.sourceLineIds.join(",")}`),
        skills: parsed.skills.map((s) => `${s.category ?? "-"}: ${s.items.length} items`),
        certifications: parsed.certifications.map((x) => x.text),
        achievements: parsed.achievements.map((x) => x.text),
        languages: parsed.languages,
        custom: parsed.customSections.map((s) => `${s.title} (${s.style}): ${s.items.length} items`),
        unmatched: parsed.unmatchedText,
        years: `${years.uniqueMonths} months, ${years.level}${years.missingDates ? ", missing dates" : ""}`,
      };
      fs.writeFileSync(`${base}.parse.json`, JSON.stringify(summary, null, 2));
      console.log(`ok   ${f}  conf=${parsed.meta.localConfidence}  jobs=${parsed.experience.length} proj=${parsed.projects.length} edu=${parsed.education.length} level=${years.level}`);
    } catch (err) {
      console.log(`FAIL ${f}: ${(err as Error).message}`);
    }
  }
}

main();
