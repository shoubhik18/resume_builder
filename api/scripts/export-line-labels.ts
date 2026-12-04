import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import type { ParsedResumeV2 } from "../src/services/parsing/v2/assemble";
import { trainingRows, type LabeledLine } from "../src/services/parsing/local/line-labels";

/**
 * Writes one JSON row per resume line ({ x, y, text, source }) for training the line model.
 *
 *   tsx scripts/export-line-labels.ts [out.jsonl] [--limit N]
 *     Reads saved V2 parses from resume_uploads. Only parses that carry their line assignment are used.
 *
 *   tsx scripts/export-line-labels.ts [out.jsonl] --from-files <dir>
 *     Parses every PDF and DOCX in <dir> with the AI review forced on, so AI labels each line once, offline.
 *     Add --teacher local to label with the local parser instead (no tokens; only useful to smoke-test the pipeline,
 *     because a model trained on those labels learns the rules it already has).
 *
 * Review the output before training: the labels are as good as the parses they come from.
 */
type Labeled = { source: string; parsed: Partial<ParsedResumeV2> | null };

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
}

async function* fromDatabase(limit: number): AsyncGenerator<Labeled> {
  const { desc, isNotNull } = await import("drizzle-orm");
  const { db } = await import("../src/db");
  const { resumeUploads } = await import("../src/db/schema");
  const rows = await db
    .select({ id: resumeUploads.id, parseResult: resumeUploads.parseResult })
    .from(resumeUploads)
    .where(isNotNull(resumeUploads.parseResult))
    .orderBy(desc(resumeUploads.createdAt))
    .limit(limit);
  for (const row of rows) yield { source: row.id, parsed: row.parseResult as Partial<ParsedResumeV2> | null };
}

async function* fromFiles(dir: string, teacher: "ai" | "local"): AsyncGenerator<Labeled> {
  const { parseResumeV2 } = await import("../src/services/parsing/v2/parse-resume-v2");
  const options = teacher === "ai" ? { aiReview: true, confidenceThreshold: 1.01 } : { aiReview: false };
  for (const f of fs.readdirSync(dir).filter((x) => /\.(pdf|docx)$/i.test(x))) {
    const kind = path.extname(f).slice(1).toLowerCase() as "pdf" | "docx";
    try {
      const parsed = await parseResumeV2(fs.readFileSync(path.join(dir, f)), kind, options);
      yield { source: f, parsed };
    } catch (err) {
      console.warn(`Skipped ${f}: ${(err as Error).message}`);
    }
  }
}

async function main() {
  const first = process.argv[2];
  const out = path.resolve(first && !first.startsWith("--") ? first : "ml/resume-lines/data/lines.jsonl");
  const dir = arg("--from-files");
  const teacher = arg("--teacher") === "local" ? "local" : "ai";
  const source = dir ? fromFiles(path.resolve(dir), teacher) : fromDatabase(Number(arg("--limit") ?? 5000));

  fs.mkdirSync(path.dirname(out), { recursive: true });
  const stream = fs.createWriteStream(out);
  let resumes = 0;
  let lines = 0;
  const counts: Record<string, number> = {};
  for await (const { source: id, parsed } of source) {
    if (!parsed?.assignment || !Array.isArray(parsed.sourceLines) || parsed.sourceLines.length < 5) continue;
    const rows: LabeledLine[] = trainingRows(parsed.sourceLines, parsed.assignment);
    for (const r of rows) {
      stream.write(`${JSON.stringify({ ...r, source: id })}\n`);
      counts[r.y] = (counts[r.y] ?? 0) + 1;
    }
    lines += rows.length;
    resumes++;
  }
  await new Promise<void>((resolve) => stream.end(resolve));
  console.log(`Wrote ${lines} lines from ${resumes} resume(s) to ${out}`);
  console.log("Lines per label:", counts);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
