/** Epoch ms for sorting; missing or invalid dates sort last (0). */
export function postedTimestamp(iso?: string | Date | null): number {
  if (iso == null) return 0;
  if (iso instanceof Date) {
    const t = iso.getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  const trimmed = iso.trim();
  if (!trimmed) return 0;
  const t = Date.parse(trimmed);
  return Number.isNaN(t) ? 0 : t;
}

export interface DateFirstSortable {
  matchScore: number;
  matchedSkills: readonly string[];
  postedDate?: string;
  postedAt?: Date | null;
}

/** Newest first, then match score, then overlap count. */
export function compareJobsDateFirst(a: DateFirstSortable, b: DateFirstSortable): number {
  const aPosted = postedTimestamp(a.postedDate) || postedTimestamp(a.postedAt);
  const bPosted = postedTimestamp(b.postedDate) || postedTimestamp(b.postedAt);
  return (
    bPosted - aPosted ||
    b.matchScore - a.matchScore ||
    b.matchedSkills.length - a.matchedSkills.length
  );
}