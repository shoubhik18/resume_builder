/**
 * Job platforms: the single source of truth for the value the scraper writes
 * to raw_jobs.platform AND the key the canonical-provider registry resolves.
 * Never spell these strings anywhere else.
 *
 * Adding a platform (see docs/adding-a-provider.md):
 *   MICROSOFT_CAREERS: "Microsoft Careers"
 *   AMAZON_JOBS:       "Amazon Jobs"
 * Add the entry here only together with its scraper and canonical provider,
 * so the registry never advertises a platform it cannot parse.
 */
export const PLATFORMS = {
  GOOGLE_CAREERS: "Google Careers",
} as const;

export type Platform = (typeof PLATFORMS)[keyof typeof PLATFORMS];
