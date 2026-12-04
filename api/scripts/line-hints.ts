import fs from "node:fs";
import path from "node:path";
import { extractDocument } from "../src/services/parsing/v2/extract";
import { predictLineHints } from "../src/services/parsing/local/line-model";

/** Prints the line model's top label for each line. usage: RESUME_LOCAL_MODEL=<model.onnx> tsx scripts/line-hints.ts <resume> */
async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("usage: tsx scripts/line-hints.ts <resume.pdf|resume.docx>");
  const kind = path.extname(file).slice(1).toLowerCase() as "pdf" | "docx";
  const doc = await extractDocument(fs.readFileSync(file), kind);
  const hints = await predictLineHints(doc.lines);
  if (!hints) {
    console.log("No line model loaded. Set RESUME_LOCAL_MODEL to a model.onnx path and install onnxruntime-node.");
    return;
  }
  for (const l of doc.lines) {
    const [label, p] = Object.entries(hints.get(l.id) ?? {}).sort((a, b) => b[1] - a[1])[0] ?? ["?", 0];
    console.log(`${String(l.id).padStart(3)}  ${label.padEnd(12)} ${p.toFixed(2)}  ${l.text}`);
  }
}

main();
