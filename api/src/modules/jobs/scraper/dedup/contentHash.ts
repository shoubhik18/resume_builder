import { createHash } from "node:crypto";

const ZERO_WIDTH = /[​-‍⁠﻿]/g;

/**
 * Fingerprint of a posting's text, the same for every platform. Two scrapes
 * of the same posting hash equal even if whitespace, line endings, case or
 * Unicode forms differ. Connectors must put only the posting itself in
 * rawText — no "posted 3 days ago" or applicant counts — or reposts of the
 * same text will not be recognized.
 */
export function computeContentHash(rawText: string): string {
  const normalized = rawText
    .normalize("NFKC")
    .replace(ZERO_WIDTH, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  return createHash("sha256").update(normalized).digest("hex");
}
