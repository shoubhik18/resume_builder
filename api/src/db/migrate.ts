import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import path from "path";
import { fileURLToPath } from "url";
import * as dotenv from "dotenv";

import { runJobMigrations } from "@/modules/jobs/db/migrate";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(): Promise<void> {
  const connectionString = process.env.DATABASE_URL || "postgres://127.0.0.1:5432/resume_builder";
  console.log("[MIGRATE] Connecting to database for migrations...");
  const migrationClient = postgres(connectionString, { max: 1 });
  const db = drizzle(migrationClient);

  try {
    const migrationsFolder = path.resolve(__dirname, "../../drizzle");
    console.log(`[MIGRATE] Applying Drizzle migrations from ${migrationsFolder}...`);
    await migrate(db, { migrationsFolder });
    console.log("[MIGRATE] Applying job suggestion migrations (schema job_suggestor)...");
    await runJobMigrations(connectionString);
    console.log("[MIGRATE] All migrations applied successfully.");
    await migrationClient.end();
  } catch (error) {
    console.error("[MIGRATE] Migration failed:", error);
    await migrationClient.end().catch(() => {});
    process.exit(1);
  }
}

// Execute standalone if directly invoked
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runMigrations()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
