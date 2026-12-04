import { app } from "@/app";
import { env } from "@/config/env";
import { ensureDatabase } from "@/db/ensure-schema";
import { purgeStaleEmbeddings } from "@/modules/jobs/embeddings/purge-stale-embeddings";
import { checkMigrationsCurrent } from "@/db/check-migrations";
import { sqlClient } from "@/db";

async function main() {
  if (process.env.NODE_ENV !== "production") {
    await ensureDatabase();
  } else {
    await checkMigrationsCurrent();
  }

  try {
    await purgeStaleEmbeddings();
  } catch (err) {
    console.warn("Could not clear old embeddings:", err instanceof Error ? err.message : err);
  }

  const server = app.listen(env.port, () => {
    console.log(`API server listening on http://localhost:${env.port}`);
  });

  // Resume AI parse can take 1–3 minutes; keep sockets open for the full upload path.
  server.requestTimeout = 300_000;
  server.headersTimeout = 310_000;
  server.timeout = 300_000;

  const gracefulShutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      console.log("HTTP server closed.");
      try {
        await sqlClient.end({ timeout: 5 });
        console.log("Database connections closed.");
      } catch (err) {
        console.error("Error closing database connections:", err);
      }
      process.exit(0);
    });

    // Force exit after 10s if graceful shutdown hangs
    setTimeout(() => {
      console.error("Could not close connections in time, forcefully shutting down");
      process.exit(1);
    }, 10_000).unref();
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
}

main().catch((error) => {
  console.error("API failed to start:", error instanceof Error ? error.message : error);
  process.exit(1);
});
