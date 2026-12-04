import type { ScrapeOptions, ScraperProvider } from "../interfaces/scraperProvider.interface.js";
import type { ScraperRunResult } from "../types/scraper.types.js";

import { rawJobRepository } from "../repositories/rawJob.repository.js";
import { jobExpiryService } from "./jobExpiry.service.js";
import { jobProcessingProducer } from "../../queues/job-processing.producer.js";

class ScraperService {
  async scrape(provider: ScraperProvider, options: ScrapeOptions = {}): Promise<ScraperRunResult> {
    const startedAt = new Date();

    console.log("\n========================================");
    console.log(`🚀 Starting ${provider.name} Scraper${options.maxJobs ? ` (limit ${options.maxJobs})` : ""}`);
    console.log("========================================\n");

    const jobs = await provider.scrape(options);

    console.log(`📥 ${provider.name}: ${jobs.length} job(s) scraped.`);

    const persistence = await rawJobRepository.createMany(jobs);

    console.log(
      `💾 Inserted ${persistence.inserted.length} new RawJob(s), skipped ${persistence.duplicates} duplicate(s).`,
    );
    console.log("📨 Queueing newly inserted jobs...");

    let processed = 0;
    let processingFailed = 0;

    for (const rawJob of persistence.inserted) {
      try {
        console.log(`📨 Queueing: ${rawJob.jobTitle}`);

        await jobProcessingProducer.enqueue(rawJob.id);

        await rawJobRepository.markQueued(rawJob.id);

        processed++;
      } catch (error) {
        processingFailed++;

        console.error(`❌ Failed queueing: ${rawJob.jobTitle}`);

        console.error(error);
      }
    }

    // Jobs of this platform that the scrape did not see may have been taken
    // down: confirm each against the site and delete the expired ones. A
    // failure here must not fail the scrape itself.
    let expired = 0;

    if (options.maxJobs) {
      // A limited run sees only part of the site, so "not seen" says nothing about expiry.
      console.log("🧹 Expiry check skipped (limited run).");
    } else try {
      console.log("🧹 Checking jobs not seen in this scrape for expiry...");

      const expiry = await jobExpiryService.expireUnseen(provider.name, jobs);

      expired = expiry?.deleted ?? 0;

      console.log(
        expiry
          ? `🧹 Expiry: ${expiry.deleted} expired job(s) deleted, ${expiry.open} still open, ${expiry.unknown} unknown${expiry.stoppedEarly ? " (stopped early: rate limited?)" : ""}.`
          : "🧹 Expiry check skipped (no jobs scraped, or no availability checker for this platform).",
      );
    } catch (error) {
      console.error("❌ Expiry check failed; the scrape itself is unaffected.");

      console.error(error);
    }

    const completedAt = new Date();

    const result: ScraperRunResult = {
      provider: provider.name,

      startedAt,

      completedAt,

      durationMs: completedAt.getTime() - startedAt.getTime(),

      scraped: jobs.length,

      inserted: persistence.inserted.length,

      duplicates: persistence.duplicates,

      processed,

      expired,

      failed: persistence.failed + processingFailed,
    };

    console.log("\n========================================");
    console.log("📊 Scraper Summary");
    console.log("========================================");
    console.table({
      ...result,

      startedAt: result.startedAt.toISOString(),

      completedAt: result.completedAt.toISOString(),

      durationMs: `${result.durationMs} ms`,
    });
    console.log("========================================\n");

    return result;
  }
}

export const scraperService = new ScraperService();
