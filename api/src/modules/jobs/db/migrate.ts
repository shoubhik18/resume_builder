import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** The job tables keep their own migration journal inside their schema. */
export const JOB_MIGRATIONS_SCHEMA = "job_suggestor";
export const JOB_MIGRATIONS_TABLE = "__drizzle_migrations";

/**
 * drizzle/job_suggestor, found by walking up from this file so it resolves
 * both from src/ (tsx) and from the bundled dist/server.js.
 */
export function jobMigrationsFolder(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 6; depth += 1) {
    const candidate = path.join(dir, "drizzle", "job_suggestor");
    if (fs.existsSync(path.join(candidate, "meta", "_journal.json"))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error("Could not find drizzle/job_suggestor/meta/_journal.json for the job tables.");
}

function expectedMigrationCount(): number {
  const journalPath = path.join(jobMigrationsFolder(), "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf-8")) as { entries?: unknown[] };
  return Array.isArray(journal.entries) ? journal.entries.length : 0;
}

/**
 * Applies the job_suggestor migrations. Uses its own single-connection client,
 * as the postgres-js migrator requires (max: 1).
 */
export async function runJobMigrations(connectionString: string): Promise<void> {
  const client = postgres(connectionString, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), {
      migrationsFolder: jobMigrationsFolder(),
      migrationsSchema: JOB_MIGRATIONS_SCHEMA,
      migrationsTable: JOB_MIGRATIONS_TABLE,
    });
  } finally {
    await client.end({ timeout: 5 });
  }
}

type SqlClient = postgres.Sql<Record<string, unknown>>;

/** Throws when the job_suggestor migrations have not all been applied. */
export async function checkJobMigrationsCurrent(client: SqlClient): Promise<void> {
  const expected = expectedMigrationCount();
  if (expected === 0) return;

  const [table] = await client<{ exists: boolean }[]>`
    SELECT to_regclass(${`${JOB_MIGRATIONS_SCHEMA}.${JOB_MIGRATIONS_TABLE}`}) IS NOT NULL AS exists
  `;
  let applied = 0;
  if (table?.exists) {
    const [row] = await client<{ count: string }[]>`
      SELECT count(*)::text AS count FROM ${client(JOB_MIGRATIONS_SCHEMA)}.${client(JOB_MIGRATIONS_TABLE)}
    `;
    applied = Number(row?.count ?? 0);
  }

  if (applied < expected) {
    throw new Error(
      `[FATAL] Job suggestion migrations are outdated (applied: ${applied}, expected: ${expected}). Please run 'npm run db:migrate' before starting the API server.`,
    );
  }
}
