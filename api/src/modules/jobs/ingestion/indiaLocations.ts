import type { CanonicalResume } from "../resumes/schemas/canonicalResume.schema.js";

export const INDIA_CITY_ALIASES: Record<string, readonly string[]> = {
  bengaluru: ["bengaluru", "bangalore", "blr"],
  mumbai: ["mumbai", "bombay"],
  delhi: ["delhi", "new delhi", "ncr", "gurugram", "gurgaon", "noida", "ghaziabad"],
  hyderabad: ["hyderabad", "hyd"],
  chennai: ["chennai", "madras"],
  pune: ["pune", "poona"],
  kolkata: ["kolkata", "calcutta"],
  ahmedabad: ["ahmedabad"],
};

const DEFAULT_CITY = "India";

function textIncludesAny(haystack: string, needles: readonly string[]): boolean {
  const h = haystack.toLowerCase();
  return needles.some((n) => h.includes(n));
}

export function guessCityFromResume(resume: CanonicalResume): string {
  const blobs = [
    resume.personal.location?.city,
    ...resume.experience.map((e) => e.location?.city),
    ...resume.education.map((e) => e.location?.city),
  ]
    .filter(Boolean)
    .join(" ");

  for (const [canonical, aliases] of Object.entries(INDIA_CITY_ALIASES)) {
    if (textIncludesAny(blobs, aliases)) {
      return canonical === "delhi" ? "Delhi NCR" : canonical.charAt(0).toUpperCase() + canonical.slice(1);
    }
  }
  return DEFAULT_CITY;
}

export function locationMatchesUserPref(jobLocation: string, userCity: string): boolean {
  const loc = jobLocation.toLowerCase();
  if (!loc.trim()) return true;
  if (userCity.toLowerCase() === "india") return true;
  const key = userCity.toLowerCase().replace(/\s+/g, "");
  for (const [canonical, aliases] of Object.entries(INDIA_CITY_ALIASES)) {
    if (userCity.toLowerCase().includes(canonical) || aliases.some((a) => userCity.toLowerCase().includes(a))) {
      return aliases.some((a) => loc.includes(a));
    }
    if (key.includes(canonical)) return aliases.some((a) => loc.includes(a));
  }
  return loc.includes(userCity.toLowerCase()) || userCity.toLowerCase().includes("india");
}