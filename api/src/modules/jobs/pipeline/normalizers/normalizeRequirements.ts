import type { Requirements } from "../schemas/canonicalJob.schema.js";

import {
  cleanAndSortStringArray,
  cleanStringArray,
  normalizeString,
} from "./utils/index.js";

export function normalizeRequirements(
  requirements: Requirements,
): Requirements {
  return {
    minimumEducation: normalizeString(
      requirements.minimumEducation,
    ),

    preferredEducation: normalizeString(
      requirements.preferredEducation,
    ),

    // Unknown stays unknown: never invent "0 years".
    minimumExperienceYears: requirements.minimumExperienceYears,

    preferredExperienceYears: requirements.preferredExperienceYears,

    // Qualification lists are prose in posting order (most important first).
    requiredExperience: cleanStringArray(
      requirements.requiredExperience,
    ),

    preferredExperience: cleanStringArray(
      requirements.preferredExperience,
    ),

    // Tag-like lists: order carries no meaning, sorted for stable output.

    certifications: cleanAndSortStringArray(
      requirements.certifications,
    ),

    languages: cleanAndSortStringArray(
      requirements.languages,
    ),

    domainKnowledge: cleanAndSortStringArray(
      requirements.domainKnowledge,
    ),
  };
}