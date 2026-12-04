import { extractDocx } from "./extract-docx";
import { extractPdf } from "./extract-pdf";
import { normalizeLines } from "./normalize-lines";
import type { ExtractedDocument } from "./types";

export async function extractDocument(buffer: Buffer, kind: "pdf" | "docx"): Promise<ExtractedDocument> {
  const r = kind === "pdf" ? await extractPdf(buffer) : await extractDocx(buffer);
  return { lines: normalizeLines(r.rawLines, kind), links: r.links, pageCount: r.pageCount, source: kind };
}
