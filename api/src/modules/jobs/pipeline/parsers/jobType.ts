/**
 * Provider-agnostic employment-type and work-mode parsing.
 * Phrases are specific on purpose: "contractual partner" is not a contract
 * role, "hybrid cloud" is not a hybrid role, "remote sensing" is not remote.
 */

export type EmploymentType =
  | "Full-time"
  | "Part-time"
  | "Internship"
  | "Contract"
  | "Freelance"
  | "Temporary"
  | "Apprenticeship"
  | "Volunteer"
  | "Self-employed"
  | "Other";

export type WorkMode = "On-site" | "Hybrid" | "Remote" | "Unknown";

/**
 * The employment type the posting states. "Other" when it does not say —
 * never a Full-time default.
 */
export function parseEmploymentType(text: string, title: string): EmploymentType {
  if (/\bintern(ship)?\b/i.test(title)) return "Internship";
  if (/\bapprentice(ship)?\b/i.test(title) || /\bapprenticeship\b/i.test(text)) return "Apprenticeship";
  if (/\bpart[- ]time\b/i.test(text) || /\bpart[- ]time\b/i.test(title)) return "Part-time";
  if (/\b(contract (?:role|position|basis|assignment)|contractor\b|fixed[- ]term)/i.test(text)) return "Contract";
  if (/\btemporary (?:role|position|assignment)\b/i.test(text)) return "Temporary";
  if (/\binternship\b/i.test(text)) return "Internship";
  if (/\bfull[- ]time\b/i.test(text) || /\bfull[- ]time\b/i.test(title)) return "Full-time";

  return "Other";
}

/** The work mode the posting states; "Unknown" when it does not say. */
export function parseWorkMode(text: string): WorkMode {
  if (/\bhybrid (?:role|position|job|work(?:ing)?|schedule|model|arrangement)\b/i.test(text)) {
    return "Hybrid";
  }

  if (
    /\b(fully remote|100% remote|remote[- ]first|remote[- ]eligible|remote[- ]friendly|work from (?:home|anywhere)|remote (?:role|position|job|opportunity|work)|(?:role|position|job) is remote)\b/i.test(
      text,
    )
  ) {
    return "Remote";
  }

  if (
    /\b((?:role|position|job) is (?:based )?(?:on-?site|in[- ]office)|(?:on-?site|in[- ]office) (?:role|position|job))\b/i.test(
      text,
    )
  ) {
    return "On-site";
  }

  return "Unknown";
}
