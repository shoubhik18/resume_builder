import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

export interface SemanticIssue {
  code: string;
  field: string;
  severity: "error" | "warning";
  message: string;
}

const MIN_SUMMARY_LENGTH = 50;

// Labels from careers-page chrome (Material icon names, buttons) that a
// broken extractor can mistake for the job title.
const UI_CHROME_LABELS = new Set([
  "apply",
  "apply now",
  "bar_chart",
  "corporate_fare",
  "info_outline",
  "place",
  "search",
  "share",
  "x",
]);

const isBlank = (value: string | undefined) => !value?.trim();

/**
 * Checks that a schema-valid canonical job is also plausible.
 *
 * - "error":   the parse failed; the job must not be saved.
 * - "warning": the job is usable but incomplete; save it and flag it.
 *
 * Pure: provider-agnostic, no I/O.
 */
export function jobSemanticValidator(job: CanonicalJob): SemanticIssue[] {
  const issues: SemanticIssue[] = [];

  const error = (code: string, field: string, message: string) =>
    issues.push({ code, field, severity: "error", message });

  const warning = (code: string, field: string, message: string) =>
    issues.push({ code, field, severity: "warning", message });

  /* ------------------------------ errors ------------------------------ */

  if (isBlank(job.job.title)) {
    error("EMPTY_TITLE", "job.title", "Job title is empty.");
  }

  if (isBlank(job.company.name)) {
    error("EMPTY_COMPANY", "company.name", "Company name is empty.");
  }

  const responsibilityCount = Object.values(job.responsibilities).reduce(
    (total, items) => total + items.length,
    0,
  );

  const qualificationCount =
    job.requirements.requiredExperience.length +
    job.requirements.preferredExperience.length;

  if (responsibilityCount === 0 && qualificationCount === 0) {
    error(
      "NO_CONTENT",
      "responsibilities",
      "The job has neither responsibilities nor qualifications.",
    );
  }

  const numbers: [string, number | undefined][] = [
    ["compensation.minimumSalary", job.compensation.minimumSalary],
    ["compensation.maximumSalary", job.compensation.maximumSalary],
    ["requirements.minimumExperienceYears", job.requirements.minimumExperienceYears],
    ["requirements.preferredExperienceYears", job.requirements.preferredExperienceYears],
  ];

  for (const [field, value] of numbers) {
    if (value !== undefined && value < 0) {
      error("NEGATIVE_NUMBER", field, `${field} is negative (${value}).`);
    }
  }

  const { minimumSalary, maximumSalary } = job.compensation;

  if (
    minimumSalary !== undefined &&
    maximumSalary !== undefined &&
    minimumSalary > maximumSalary
  ) {
    error(
      "SALARY_RANGE_INVERTED",
      "compensation",
      `Minimum salary ${minimumSalary} exceeds maximum ${maximumSalary}.`,
    );
  }

  /* ----------------------------- warnings ----------------------------- */

  const hasLocation =
    !isBlank(job.location.city) ||
    !isBlank(job.location.state) ||
    !isBlank(job.location.country);

  if (!hasLocation && job.job.workMode !== "Remote") {
    warning("NO_LOCATION", "location", "No location and the job is not remote.");
  }

  if (minimumSalary === undefined && maximumSalary === undefined) {
    warning("NO_SALARY", "compensation", "No salary stated.");
  }

  if (job.job.summary.trim().length < MIN_SUMMARY_LENGTH) {
    warning(
      "SHORT_SUMMARY",
      "job.summary",
      `Summary is shorter than ${MIN_SUMMARY_LENGTH} characters.`,
    );
  }

  if (UI_CHROME_LABELS.has(job.job.title.trim().toLowerCase())) {
    warning(
      "TITLE_LOOKS_LIKE_UI",
      "job.title",
      `Title "${job.job.title}" looks like a page control, not a job title.`,
    );
  }

  return issues;
}
