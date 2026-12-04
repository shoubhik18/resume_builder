import type { RawJob } from "../types/rawJob.types.js";

export interface ScrapeOptions {
  /** Stop after this many listings (small dev or test runs). Unset: scrape everything. */
  maxJobs?: number;
}

export interface ScraperProvider {
  readonly id: string;

  readonly name: string;

  scrape(options?: ScrapeOptions): Promise<RawJob[]>;
}