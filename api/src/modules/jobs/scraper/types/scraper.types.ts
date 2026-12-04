import type { RawJob as RawJobEntity } from "../../db/schema.js";

export interface ScraperPersistenceResult<T> {
  inserted: T[];
  duplicates: number;
  failed: number;
}

export interface ScraperRunResult {
  provider: string;

  startedAt: Date;

  completedAt: Date;

  durationMs: number;

  scraped: number;

  inserted: number;

  duplicates: number;

  processed: number;

  /** Stored jobs of this platform the site confirmed taken down, now deleted. */
  expired: number;

  failed: number;
}

export type RawJobPersistenceResult =
  ScraperPersistenceResult<RawJobEntity>;