import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { sqlClient } from "@/db";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function checkMigrationsCurrent(): Promise<void> {
  const journalPath = path.resolve(__dirname, "../../drizzle/meta/_journal.json");
  if (!fs.existsSync(journalPath)) {
    console.warn("[MIGRATE] No drizzle _journal.json found; skipping migration currency check.");
    return;
  }

  let expectedCount = 0;
  try {
    const raw = fs.readFileSync(journalPath, "utf-8");
    const parsed = JSON.parse(raw);
    expectedCount = Array.isArray(parsed?.entries) ? parsed.entries.length : 0;
  } catch (err) {
    console.warn("[MIGRATE] Failed to read _journal.json; skipping currency check.", err);
    return;
  }

  if (expectedCount === 0) return;

  // Check both possible schemas: "drizzle" and "public"
  const [drizzleTableExists] = await sqlClient<{ exists: boolean }[]>`
    SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS exists;
  `;
  const [publicTableExists] = await sqlClient<{ exists: boolean }[]>`
    SELECT to_regclass('public.__drizzle_migrations') IS NOT NULL AS exists;
  `;

  let appliedCount = 0;
  if (drizzleTableExists?.exists) {
    const [row] = await sqlClient<{ count: string }[]>`
      SELECT count(*)::text as count FROM "drizzle"."__drizzle_migrations";
    `;
    appliedCount = Number(row?.count || 0);
  } else if (publicTableExists?.exists) {
    const [row] = await sqlClient<{ count: string }[]>`
      SELECT count(*)::text as count FROM "public"."__drizzle_migrations";
    `;
    appliedCount = Number(row?.count || 0);
  } else {
    throw new Error(
      "[FATAL] Production database migrations have not been initialized. Please run 'npm run db:migrate' before starting the API server."
    );
  }

  if (appliedCount < expectedCount) {
    throw new Error(
      `[FATAL] Production database migrations are outdated (applied: ${appliedCount}, expected: ${expectedCount}). Please run 'npm run db:migrate' before starting the API server.`
    );
  }
}
