import fs from "node:fs";
import path from "node:path";
import { extractDocument } from "../src/services/parsing/v2/extract";
import { parseLocal } from "../src/services/parsing/local";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: tsx scripts/local-parse.ts <resume.pdf|resume.docx>");
  const kind = path.extname(file).slice(1).toLowerCase() as "pdf" | "docx";
  const doc = await extractDocument(fs.readFileSync(file), kind);
  const result = parseLocal(doc);
  console.log(JSON.stringify(result, null, 2));
}

main();
