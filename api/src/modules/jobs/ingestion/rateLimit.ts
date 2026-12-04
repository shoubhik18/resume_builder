import { env } from "@/config/env";

/** In-process per-user cap on live aggregator fetches (per hour). */
class IngestionRateLimit {
  private readonly buckets = new Map<string, { windowStart: number; count: number }>();

  allow(userId: string): boolean {
    if (env.nodeEnv === "test") return true;
    const bucket = this.buckets.get(userId);
    if (!bucket) return true;
    const hourMs = 60 * 60_000;
    if (Date.now() - bucket.windowStart > hourMs) {
      this.buckets.delete(userId);
      return true;
    }
    return bucket.count < env.jobIngestionMaxPerHour;
  }

  record(userId: string): void {
    if (env.nodeEnv === "test") return;
    const hourMs = 60 * 60_000;
    const now = Date.now();
    const bucket = this.buckets.get(userId);
    if (!bucket || now - bucket.windowStart > hourMs) {
      this.buckets.set(userId, { windowStart: now, count: 1 });
      return;
    }
    bucket.count += 1;
  }
}

export const ingestionRateLimit = new IngestionRateLimit();