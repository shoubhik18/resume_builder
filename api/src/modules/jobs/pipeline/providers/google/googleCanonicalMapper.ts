// src/modules/jobs/providers/google/googleCanonicalMapper.ts
import type { RawJob } from "../../../db/schema.js";
import type { CanonicalJob } from "../../schemas/canonicalJob.schema.js";

import { createEmptyCanonicalJob } from "../../schemas/createEmptyCanonicalJob.js";
import { parseEducation } from "../../parsers/education.js";
import { parseYearsOfExperience } from "../../parsers/experience.js";
import { parseEmploymentType, parseWorkMode } from "../../parsers/jobType.js";
import { parseLocation } from "../../parsers/location.js";
import { parseCompensation } from "../../parsers/salary.js";
import { truncateAtWordBoundary } from "../../parsers/text.js";

import type { GoogleSections } from "./googleSectionExtractor.js";

const SUMMARY_MAX_LENGTH = 500;

/**
 * Maps Google Careers sections onto the canonical job. Only Google-specific
 * knowledge lives here (the level labels); everything else is delegated to
 * the shared, provider-agnostic parsers.
 */
class GoogleCanonicalMapper {
  toCanonicalJob(
    sections: GoogleSections,
    rawJob: RawJob,
    providerId: string,
  ): CanonicalJob {
    const canonical = createEmptyCanonicalJob({
      providerId,
      parserVersion: sections.version,
      processedAt: sections.extractedAt,
    });

    const minimum = sections.minimumQualifications;
    const preferred = sections.preferredQualifications;

    // Text that may state employment type or work mode. Not the legal
    // boilerplate ("contractual partner") at the end of the posting.
    const statedTerms = [sections.title, sections.about, ...minimum, ...preferred].join("\n");

    canonical.job = {
      ...canonical.job,
      title: sections.title,
      summary: truncateAtWordBoundary(sections.about, SUMMARY_MAX_LENGTH),
      description: sections.about,
      jobLevel: this.mapLevel(sections.level),
      employmentType: parseEmploymentType(statedTerms, sections.title),
      workMode: parseWorkMode(statedTerms),
    };

    canonical.company = {
      ...canonical.company,
      // The posting's own header ("YouTube") is more specific than the
      // scraper's company column ("Google").
      name: sections.company || rawJob.companyName,
      website: rawJob.companyWebsite ?? "",
    };

    const [primaryLocation, ...otherLocations] = sections.locations.map(parseLocation);

    canonical.location = {
      ...canonical.location,
      ...primaryLocation,
      additional: otherLocations,
    };

    canonical.metadata = {
      ...canonical.metadata,
      warnings: [...sections.warnings],
    };

    canonical.requirements = {
      ...canonical.requirements,
      minimumEducation: parseEducation(minimum),
      preferredEducation: parseEducation(preferred),
      minimumExperienceYears: parseYearsOfExperience(minimum),
      preferredExperienceYears: parseYearsOfExperience(preferred),
      requiredExperience: minimum,
      preferredExperience: preferred,
    };

    canonical.responsibilities = {
      ...canonical.responsibilities,
      primary: sections.responsibilities,
    };

    // Google states pay inside "About the job", e.g.
    // "US: $174000 - $252000 (USD) + 15% bonus target + equity + benefits".
    const pay = parseCompensation(sections.about);
    const primary = pay.ranges[0];

    canonical.compensation = {
      bonus: pay.bonus,
      equity: pay.equity,
      currency: primary?.currency,
      minimumSalary: primary?.min,
      maximumSalary: primary?.max,
      salaryPeriod: primary?.period,
    };

    return canonical;
  }

  private mapLevel(level: string): CanonicalJob["job"]["jobLevel"] {
    switch (level.toLowerCase()) {
      case "early":
        return "Entry";

      case "mid":
        return "Mid";

      case "advanced":
        return "Senior";

      default:
        return "Other";
    }
  }
}

export const googleCanonicalMapper = new GoogleCanonicalMapper();
