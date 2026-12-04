import { CanonicalJobSchema } from "../schemas/canonicalJob.schema.js";
import { ParseError } from "../errors/jobErrors.js";
import { jobSemanticValidator } from "../validators/jobSemanticValidator.js";

import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

class JobValidatorService {
  validate(
    job: CanonicalJob,
  ): CanonicalJob {
    const result = CanonicalJobSchema.safeParse(job);

    if (!result.success) {
      // A schema failure is deterministic: surface it as a non-retryable
      // ParseError that names every failing field.
      const issues = result.error.issues.map((issue) => ({
        code: issue.code,
        field: issue.path.join("."),
        message: issue.message,
      }));

      throw new ParseError(
        `Canonical job failed schema validation: ${issues
          .map((i) => `${i.field} (${i.message})`)
          .join("; ")}`,
        issues,
        { cause: result.error },
      );
    }

    // Schema-valid is not the same as plausible: a broken extraction yields
    // a well-typed job full of empty strings.
    const semanticIssues = jobSemanticValidator(result.data);

    const errors = semanticIssues.filter((i) => i.severity === "error");

    if (errors.length > 0) {
      throw new ParseError(
        `Canonical job failed semantic validation: ${errors
          .map((i) => `${i.field} (${i.code})`)
          .join("; ")}`,
        errors.map(({ code, field, message }) => ({ code, field, message })),
      );
    }

    const warnings = semanticIssues
      .filter((i) => i.severity === "warning")
      .map((i) => i.code);

    if (warnings.length > 0) {
      console.warn(
        `⚠️ Job "${result.data.job.title}" saved with warnings: ${warnings.join(", ")}`,
      );
    }

    return {
      ...result.data,
      metadata: {
        ...result.data.metadata,
        warnings: [...new Set([...result.data.metadata.warnings, ...warnings])],
      },
    };
  }
}

export const jobValidatorService =
  new JobValidatorService();