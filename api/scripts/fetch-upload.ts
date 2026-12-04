import "dotenv/config";
import fs from "node:fs";
import { desc, eq } from "drizzle-orm";
import { db } from "../src/db";
import { resumeUploads } from "../src/db/schema";
import { readStoredResumeBytes } from "../src/services/storage/resume-file-storage";

/** Saves the newest uploaded file for a resume. usage: tsx scripts/fetch-upload.ts <resumeId> <out.pdf> */
async function main() {
  const [resumeId, out] = process.argv.slice(2);
  if (!resumeId || !out) throw new Error("usage: tsx scripts/fetch-upload.ts <resumeId> <out.pdf>");
  const [row] = await db.select().from(resumeUploads).where(eq(resumeUploads.resumeId, resumeId)).orderBy(desc(resumeUploads.createdAt)).limit(1);
  if (!row) throw new Error("No upload for that resume");
  const bytes = await readStoredResumeBytes(row);
  if (!bytes) throw new Error("File bytes unavailable");
  fs.writeFileSync(out, bytes);
  console.log(`Saved ${row.originalName} (${bytes.length} bytes)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
