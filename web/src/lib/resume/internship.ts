export function isInternshipEntry(entry: { employmentType?: string | null; jobTitle?: string | null }): boolean {
  const emp = String(entry.employmentType || "").trim();
  if (/^intern/i.test(emp)) return true;
  if (/full[-\s]?time|part[-\s]?time|contract|freelance|permanent|regular/i.test(emp)) return false;
  return /intern/i.test(String(entry.jobTitle || ""));
}
