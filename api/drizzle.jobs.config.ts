import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

dotenv.config();

// Job suggestion tables: Postgres schema "job_suggestor", own migration folder
// and journal. `npm run db:migrate` applies these after GetHired's migrations.
// After generating, make sure the migration's CREATE SCHEMA statement uses
// IF NOT EXISTS: the migrator creates the schema first for its journal table.
export default defineConfig({
  schema: "./src/modules/jobs/db/schema.ts",
  out: "./drizzle/job_suggestor",
  dialect: "postgresql",
  schemaFilter: ["job_suggestor"],
  migrations: {
    schema: "job_suggestor",
    table: "__drizzle_migrations",
  },
  dbCredentials: {
    url: process.env.DATABASE_URL || "postgres://127.0.0.1:5432/resume_builder",
  },
});
