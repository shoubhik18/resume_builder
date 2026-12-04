import fs from "node:fs";
import path from "node:path";
import { extractDocument } from "../src/services/parsing/v2/extract";

/** Prints position, size, and spacing for a range of lines. usage: tsx scripts/line-geometry.ts <file> <from> <to> */
async function main() {
  const [file, from = "0", to = "9999"] = process.argv.slice(2);
  const kind = path.extname(file).slice(1).toLowerCase() as "pdf" | "docx";
  const doc = await extractDocument(fs.readFileSync(file), kind);
  for (const l of doc.lines.slice(Number(from), Number(to) + 1)) {
    console.log(`${l.id} p${l.page} x=${l.x.toFixed(1)} textX=${l.textX.toFixed(1)} y=${l.y.toFixed(1)} lh=${l.lineHeight.toFixed(1)} size=${l.size.toFixed(1)} b=${l.bullet ? 1 : 0} bold=${l.bold ? 1 : 0} | ${l.text.slice(0, 60)}`);
  }
}

main();
