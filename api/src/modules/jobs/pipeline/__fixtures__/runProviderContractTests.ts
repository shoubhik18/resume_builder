// Test utility: the contract every canonical provider must satisfy.
//
//   runProviderContractTests(myProvider, [rawJob1, rawJob2, ...]);
//
// Call it from <provider>.contract.test.ts with real scraped fixtures.

import { afterEach, describe, expect, it, vi } from "vitest";

import type { RawJob } from "../../db/schema.js";
import { ParseError } from "../errors/jobErrors.js";
import type { JobCanonicalProvider } from "../interfaces/jobCannonicalProvider.interface.js";
import { normalizeJob } from "../normalizers/normalizeJob.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import { jobValidatorService } from "../services/jobValidator.service.js";

/** The same parse path the job pipeline runs before saving. */
async function parse(provider: JobCanonicalProvider, rawJob: RawJob): Promise<CanonicalJob> {
  return jobValidatorService.validate(normalizeJob(await provider.map(rawJob)));
}

async function mapAt(provider: JobCanonicalProvider, rawJob: RawJob, isoTime: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(isoTime));

  try {
    return await provider.map(rawJob);
  } finally {
    vi.useRealTimers();
  }
}

function withoutTimestamp(job: CanonicalJob) {
  const { processedAt: _ignored, ...metadata } = job.metadata;
  return { ...job, metadata };
}

async function expectParseError(provider: JobCanonicalProvider, rawJob: RawJob) {
  let thrown: unknown;

  try {
    await parse(provider, rawJob);
  } catch (error) {
    thrown = error;
  }

  expect(thrown).toBeInstanceOf(ParseError);
}

export function runProviderContractTests(
  provider: JobCanonicalProvider,
  fixtures: readonly RawJob[],
): void {
  describe(`provider contract: ${provider.providerId}`, () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("has at least one real fixture to check against", () => {
      expect(fixtures.length).toBeGreaterThan(0);
    });

    for (const rawJob of fixtures) {
      describe(`fixture ${rawJob.id} (${rawJob.jobTitle})`, () => {
        it("produces a job that passes schema and semantic validation", async () => {
          vi.spyOn(console, "warn").mockImplementation(() => {});

          await expect(parse(provider, rawJob)).resolves.toBeDefined();
        });

        it("records which provider and parser version produced it", async () => {
          const { metadata } = await provider.map(rawJob);

          expect(metadata.providerId).toBe(provider.providerId);
          expect(metadata.parserVersion).toMatch(/\S/);
        });

        it("is deterministic for the same input, apart from processedAt", async () => {
          const first = await mapAt(provider, rawJob, "2026-01-01T00:00:00.000Z");
          const second = await mapAt(provider, rawJob, "2026-06-30T12:34:56.000Z");

          expect(withoutTimestamp(second)).toEqual(withoutTimestamp(first));
        });
      });
    }

    const template = fixtures[0];

    if (template) {
      it("rejects an empty page with a ParseError", async () => {
        await expectParseError(provider, { ...template, rawText: "" });
      });

      it("rejects text that is not a job posting with a ParseError", async () => {
        await expectParseError(provider, {
          ...template,
          rawText: "Lorem ipsum dolor sit amet\nconsectetur adipiscing elit\nsed do eiusmod tempor",
        });
      });
    }
  });
}
