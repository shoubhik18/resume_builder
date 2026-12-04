import fs from "node:fs";
import path from "node:path";
import { extractDocument } from "../src/services/parsing/v2/extract";
import { formatLinesForPrompt } from "../src/services/parsing/v2/normalize-lines";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: tsx scripts/dump-lines.ts <resume.pdf|resume.docx>");
  const kind = path.extname(file).slice(1).toLowerCase() as "pdf" | "docx";
  const doc = await extractDocument(fs.readFileSync(file), kind);
  console.log(formatLinesForPrompt(doc.lines));
  console.error(`\n${doc.lines.length} lines, ${doc.pageCount} page(s), ${doc.links.length} link(s)`);
}

main();
