# Adding a job provider (e.g. Microsoft Careers, Amazon Jobs)

A provider turns one scraped `raw_jobs` row into a canonical job. The pipeline
around it (normalize, validate, embed, save) is shared and needs no changes.

```
raw_jobs.rawText ──► <provider>SectionExtractor ──► <provider>CanonicalMapper ──► normalizeJob ──► jobValidatorService ──► save + embed
                     (site-specific)               (site-specific, thin)         (shared)          (schema + semantic)
```

## 1. Register the platform name

Add it to `src/modules/jobs/shared/platforms.ts`:

```ts
export const PLATFORMS = {
  GOOGLE_CAREERS: "Google Careers",
  MICROSOFT_CAREERS: "Microsoft Careers",
} as const;
```

The scraper must write exactly this value to `raw_jobs.platform`, and the
canonical provider must use it as its `providerId`. Never spell the string
anywhere else.

### Duplicate detection (works for every connector, if you follow these rules)

`rawJobRepository.createMany` skips a scraped job that matches a stored one
by **any** of: the same `jobUrl`; the same `platform` + `platformJobId`; or the
same `contentHash` (a hash of the normalized `rawText`, computed for you). The
rules live in `src/modules/jobs/scraper/dedup/` and are shared with the cleanup
script `src/modules/jobs/scripts/dedupe-raw-jobs.ts`. For them to work, the scraper must:

- set `platformJobId` to the site's **stable** job id (Indeed `jk`, Microsoft
  job number…), not something derived from the URL slug or title, which change;
- put only the posting in `rawText` — no "Posted 3 days ago", applicant
  counts, "similar jobs" or other page chrome that changes between visits,
  otherwise a repost of the same text gets a different hash.

Not covered yet: the same job listed on two different sites (e.g. an Indeed
copy of a Microsoft posting). Their page text differs, so none of the three
identities match.

### Expiry detection: add an availability checker

Sites take postings down; without a checker, a dead job keeps being
recommended. Add `src/modules/jobs/scraper/providers/<site>/<site>.availability.ts`
implementing `JobAvailabilityChecker` (`check({ jobUrl, platformJobId })` →
`"open" | "expired" | "unknown"`) and register it in
`src/modules/jobs/scraper/availability/availabilityCheckerRegistry.ts` under the
same `PLATFORMS` value. Rules:

- Answer `"expired"` only on a **positive** signal from the site: HTTP 404/410,
  or the site's own "job not found / no longer accepting applications" page.
  Google, for example, answers HTTP 200 with the search page and the notice
  "Job not found." — see `google.availability.ts`.
- Rate limits, errors, bot checks, unrecognized pages → `"unknown"`. Unknown
  jobs are never deleted.
- Keep the page classification a pure function and test it with trimmed real
  responses (`google.availability.test.ts`).

`npm run jobs:expire --` (dry run, `--apply` to delete) checks
every stored job of every platform that has a checker.

## 2. Capture real fixtures first

```
npx tsx --tsconfig tsconfig.json src/modules/jobs/scripts/export-job-fixtures.ts list "Microsoft Careers" 60
npx tsx --tsconfig tsconfig.json src/modules/jobs/scripts/export-job-fixtures.ts export microsoft <name>=<rawJobId> ...
```

Pick at least: a normal posting, one with no pay, one with several pay ranges
or locations, and one non-US posting. Fixtures land in
`src/modules/jobs/pipeline/__fixtures__/microsoft/`. Add the names to a
`MICROSOFT_FIXTURES` list in `__fixtures__/loadRawJobFixture.ts`.

## 3. Create the provider folder

`src/modules/jobs/pipeline/providers/microsoft/`:

| File | Responsibility |
|---|---|
| `microsoftSectionExtractor.ts` | Split the page text into raw sections (title, company, locations, qualifications, about, responsibilities, pay text). Site layout knowledge lives **only** here. Record a `warnings` entry (`MISSING_SECTION:<name>`, `MISSING_FIELD:<name>`) for anything not found, instead of guessing. Bump its `version` whenever its output changes. |
| `microsoftCanonicalMapper.ts` | Start from `createEmptyCanonicalJob({ providerId, parserVersion, processedAt })` and set only what the source provides, using the shared parsers below. Forward the extractor's warnings to `metadata.warnings`. |
| `microsoftCanonicalProvider.ts` | `implements JobCanonicalProvider`; `providerId = PLATFORMS.MICROSOFT_CAREERS`; `map(rawJob)` = extract + map. |

Then register it in `providers/jobCanonicalProviderRegistry.ts`:

```ts
this.register(microsoftCanonicalProvider);
```

## 4. Use the shared parsers — do not re-implement them

All in `src/modules/jobs/pipeline/parsers/`, provider-agnostic, unit-tested:

| Parser | Use for |
|---|---|
| `parseCompensation(text)` | Every pay range (`$`, `USD`, `£`, `€`, `₹`, `zł`, `CA$`…, `k` suffixes, `per year` / `/hr`), plus bonus/equity from the pay line. Returns all ranges in posting order; the mapper picks one (usually the first). Never assumes USD or Yearly. |
| `parseYearsOfExperience(lines)` | Years required (`5+`, `3-5`, `at least 2`, `two years`). |
| `parseEducation(lines)` | The first line that names a degree — never "line 0". |
| `parseLocation(text)` / `parseLocations(text)` | `City, State, Country` → fields; `;`-separated lists; country names recognized, nothing inferred. |
| `parseEmploymentType(text, title)` | Stated type, else `"Other"` (never a Full-time default). Pass posting text, not legal boilerplate. |
| `parseWorkMode(text)` | Stated mode, else `"Unknown"`. |
| `truncateAtWordBoundary(text, 500)` | `job.summary`. Put the full text in `job.description` — skill extraction scans it. |

Rule of thumb: **a wrong value is worse than a missing one.** If the page does
not say it, leave the field unset.

## 5. Tests

1. `microsoftSectionExtractor.test.ts` — real fixtures plus small synthetic
   pages: a missing heading yields an empty section **and** a warning, a missing
   end marker does not swallow the next section or the legal footer, wrapped
   lines merge.
2. `microsoftCanonicalProvider.test.ts` — characterization snapshots of every
   fixture (`toMatchFileSnapshot`) plus hand-checked expectations for the
   fields that matter (pay, location, education, years).
3. `microsoftCanonicalProvider.contract.test.ts` — the shared contract:

   ```ts
   runProviderContractTests(
     microsoftCanonicalProvider,
     MICROSOFT_FIXTURES.map((name) => loadRawJobFixture("microsoft", name)),
   );
   ```

   It checks that every fixture passes schema + semantic validation, records
   `providerId` and `parserVersion`, is deterministic, and that empty or
   non-job text fails with `ParseError`.
4. Extend `providers/jobCanonicalProviderRegistry.test.ts` with a round-trip:
   the platform the new scraper writes must resolve in the registry.

Run `npm test` and `npm run typecheck`. Review every snapshot diff before
accepting it with `npx vitest -u`.

## What happens to a bad parse

`jobValidatorService.validate` runs the Zod schema, then
`jobSemanticValidator`. Errors (empty title or company, no responsibilities and
no qualifications, inverted or negative numbers) throw `ParseError`: the job is
**not saved**, the raw job is marked `FAILED` with the reason, and BullMQ does
not retry it. Warnings (no salary, no location, short summary, title that looks
like a UI label) are saved in `metadata.warnings` for review.
