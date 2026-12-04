import { Redis } from "ioredis";

import { env } from "@/config/env";

// Connects as soon as this module is imported. Only the worker and the job
// scripts may import it; the API server must not (see build.mjs check).
export const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: null,
});

redis.on("connect", () => {
  console.log("✅ Redis connected successfully");
});

redis.on("error", (error) => {
  console.error("❌ Redis connection failed");
  console.error(error);
});
