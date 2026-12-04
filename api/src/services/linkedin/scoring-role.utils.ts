/** Primary role label for rubric matching (first segment before "|"). */
export function normalizeTargetJobRoleForScoring(targetJobRole: string): string {
  const primary = targetJobRole.split("|")[0]?.trim() || targetJobRole.trim();
  return primary || "Software Engineer";
}

/** Normalize skill/keyword tokens for fuzzy includes matching. */
export function normalizeSkillToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.js\b/g, "js")
    .replace(/[^a-z0-9+#\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function skillMatchesKeyword(skill: string, keyword: string): boolean {
  const s = normalizeSkillToken(skill);
  const k = normalizeSkillToken(keyword);
  if (!s || !k) return false;
  if (s.includes(k) || k.includes(s)) return true;
  const sParts = s.split(" ");
  const kParts = k.split(" ");
  return kParts.every((part) => sParts.some((sp) => sp === part || sp.includes(part) || part.includes(sp)));
}

export function textContainsSkill(text: string, skill: string): boolean {
  const normalizedText = normalizeSkillToken(text);
  const skillNorm = normalizeSkillToken(skill);
  if (!skillNorm) return false;
  return normalizedText.includes(skillNorm) || skillNorm.split(" ").some((w) => w.length > 2 && normalizedText.includes(w));
}