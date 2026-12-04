const BULLET_PREFIX = /^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219\u25CF]+\s*/;

function splitBulletLines(input: string | string[]): string[] {
  const raw = Array.isArray(input) ? input : [input];
  const result: string[] = [];
  for (const line of raw) {
    const text = String(line || "").trim();
    if (!text) continue;
    const pieces = text
      .split(/\r?\n+|(?<=\s)[•●\u2022\u25E6\u25AA\u2023\u2043\u2219\u25CF]\s+/)
      .map((l) => l.replace(BULLET_PREFIX, "").trim())
      .filter(Boolean);
    result.push(...pieces);
  }
  return result;
}

function normalizeLine(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

const MAX_NARRATIVE_CHARS = 280;

/**
 * One representation per job: bullets OR short narrative, never duplicate stacks.
 */
export function normalizeExperienceContent(
  description: string | null | undefined,
  bullets: string[] | null | undefined
): { description: string; bullets: string[] } {
  let cleanBullets = splitBulletLines(bullets || []);
  let desc = String(description || "").trim();

  if (!desc && cleanBullets.length === 0) {
    return { description: "", bullets: [] };
  }

  if (cleanBullets.length === 0) {
    const fromDesc = splitBulletLines([desc]);
    const looksLikeList =
      fromDesc.length > 1 ||
      BULLET_PREFIX.test(desc) ||
      (fromDesc.length === 1 && desc.length > 120 && desc.includes("•"));
    if (looksLikeList) {
      return { description: "", bullets: fromDesc };
    }
    return { description: desc, bullets: [] };
  }

  const bulletSet = new Set(cleanBullets.map(normalizeLine));
  const descLines = desc
    .split(/\r?\n+/)
    .map((l) => l.replace(BULLET_PREFIX, "").trim())
    .filter(Boolean);

  if (descLines.length > 0) {
    const allInBullets = descLines.every((line) => bulletSet.has(normalizeLine(line)));
    const joinedDesc = normalizeLine(descLines.join(" "));
    const joinedBullets = normalizeLine(cleanBullets.join(" "));
    if (allInBullets || joinedDesc === joinedBullets) {
      return { description: "", bullets: cleanBullets };
    }

    const merged = new Map<string, string>();
    for (const b of cleanBullets) merged.set(normalizeLine(b), b);
    for (const line of descLines) {
      const key = normalizeLine(line);
      if (!merged.has(key)) merged.set(key, line);
    }
    cleanBullets = [...merged.values()];

    const descLooksNarrative =
      descLines.length === 1 &&
      !BULLET_PREFIX.test(desc) &&
      desc.length <= MAX_NARRATIVE_CHARS &&
      !cleanBullets.some((b) => normalizeLine(b).includes(normalizeLine(desc)));

    if (!descLooksNarrative) {
      return { description: "", bullets: cleanBullets };
    }
  }

  const joinedBulletsLower = cleanBullets.join("\n").toLowerCase();
  if (desc.toLowerCase() === joinedBulletsLower) {
    return { description: "", bullets: cleanBullets };
  }

  if (desc.length > 0 && cleanBullets.some((b) => normalizeLine(desc).includes(normalizeLine(b)))) {
    return { description: "", bullets: cleanBullets };
  }

  if (cleanBullets.length > 0) {
    return { description: "", bullets: cleanBullets };
  }

  return { description: desc, bullets: cleanBullets };
}