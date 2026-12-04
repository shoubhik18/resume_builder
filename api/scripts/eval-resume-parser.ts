import fs from "node:fs";
import path from "node:path";
import "../src/config/env";
import { availableProviders } from "../src/services/parsing/v2/llm-client";
import { parseResumeV2 } from "../src/services/parsing/v2";

type Gold = {
  experience: { title: string; company: string; bullets: string[] }[];
  projects: { name: string; bullets: string[] }[];
  education: { institution: string }[];
};
const n = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function f1(pred: string[], gold: string[]) {
  const g = new Set(gold.map(n));
  const p = pred.map(n);
  const tp = p.filter((x) => g.has(x)).length;
  const prec = p.length ? tp / p.length : 0;
  const rec = g.size ? tp / g.size : 1;
  return prec + rec ? (2 * prec * rec) / (prec + rec) : 0;
}

async function main() {
  const dir = path.resolve("fixtures/resumes");
  if (!fs.existsSync(dir)) {
    console.log("No fixtures/resumes directory. Nothing to score.");
    process.exit(0);
  }
  const files = fs.readdirSync(dir).filter((f) => /\.(pdf|docx)$/i.test(f));
  const threshold = Number(process.env.EVAL_MIN_F1 ?? 0.95);
  if (files.length === 0) {
    console.log("No resume fixtures to score.");
    process.exit(0);
  }
  const engineArg = process.argv.find((a) => a.startsWith("--engine"));
  const engine = engineArg?.includes("=") ? engineArg.split("=")[1] : process.argv[process.argv.indexOf("--engine") + 1];
  const localOnly = engine === "local";
  if (!localOnly && availableProviders().length === 0) {
    console.log("No GEMINI_API_KEY or GROQ_API_KEY. Skipped the resume parser eval. Use --engine local to score the local parser.");
    process.exit(0);
  }

  let sum = 0, count = 0, failedFiles = 0;

  for (const f of files) {
    const goldPath = path.join(dir, f.replace(/\.(pdf|docx)$/i, ".gold.json"));
    if (!fs.existsSync(goldPath)) continue;
    const gold: Gold = JSON.parse(fs.readFileSync(goldPath, "utf8"));
    const kind = path.extname(f).slice(1).toLowerCase() as "pdf" | "docx";
    const out = await parseResumeV2(fs.readFileSync(path.join(dir, f)), kind, localOnly ? { aiReview: false } : {});
    if (!out) { console.log(`FAIL ${f}: parser returned null`); failedFiles++; continue; }
    const dropped = out.unmatchedText.length + (out.customSections.find((s) => s.title === "Other")?.items.length ?? 0);
    if (dropped > 0) { console.log(`WARN ${f}: ${dropped} line(s) landed outside a known section`); }

    const scores: number[] = [];
    let missingJobs = 0;
    for (const g of gold.experience) {
      const m = out.experience.find((e) => n(e.company) === n(g.company) && n(e.title) === n(g.title))
        ?? out.experience.find((e) => n(e.company) === n(g.company));
      if (!m) { missingJobs++; scores.push(0); continue; }
      scores.push(f1(m.bullets, g.bullets));
    }
    let missingProjects = 0;
    for (const g of gold.projects) {
      const m = out.projects.find((p) => n(p.name) === n(g.name));
      if (!m) { missingProjects++; scores.push(0); continue; }
      scores.push(f1(m.bullets, g.bullets));
    }
    const goldJobBullets = new Set(gold.experience.flatMap((e) => e.bullets.map(n)));
    const goldProjBullets = new Set(gold.projects.flatMap((p) => p.bullets.map(n)));
    const leak =
      out.projects.flatMap((p) => p.bullets).filter((b) => goldJobBullets.has(n(b))).length +
      out.experience.flatMap((e) => e.bullets).filter((b) => goldProjBullets.has(n(b))).length;

    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 1;
    sum += avg; count++;
    if (avg < threshold || leak > 0 || missingJobs || missingProjects) failedFiles++;
    console.log(`${avg >= threshold && !leak ? "ok  " : "FAIL"} ${f}  f1=${avg.toFixed(3)} jobs ${out.experience.length}/${gold.experience.length} projects ${out.projects.length}/${gold.projects.length} leak=${leak} parser=${out.meta.parser} localConfidence=${out.meta.localConfidence ?? "n/a"}`);
  }
  const overall = count ? sum / count : 0;
  console.log(`\noverall f1=${overall.toFixed(3)} over ${count} resumes, ${failedFiles} with problems`);
  if (count === 0 && failedFiles === 0) process.exit(0);
  process.exit(overall >= threshold && failedFiles === 0 ? 0 : 1);
}
main();
