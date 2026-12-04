import { sqlClient } from "@/db";
import {
  foreignKeySql,
  planTable,
  setDefaultSql,
  uniqueConstraintSql,
  type ColumnDefaultPlan,
  type ForeignKeyPlan,
  type UniquePlan,
} from "@/db/schema-sync";
import { schemaTables } from "@/db/schema";
import { runJobMigrations } from "@/modules/jobs/db/migrate";

type SqlClient = typeof sqlClient;

async function tableExists(client: SqlClient, table: string): Promise<boolean> {
  const [row] = await client<{ exists: boolean }[]>`
    SELECT to_regclass(${`public.${table}`}) IS NOT NULL AS exists
  `;
  return Boolean(row?.exists);
}

async function columnNames(client: SqlClient, table: string): Promise<Set<string>> {
  const rows = await client<{ column_name: string }[]>`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
  `;
  return new Set(rows.map((row) => row.column_name));
}

async function hasUnique(client: SqlClient, table: string, columns: string[]): Promise<boolean> {
  const expected = [...columns].sort();
  const rows = await client<{ columns: string[] | null }[]>`
    SELECT array_agg(a.attname ORDER BY a.attname) AS columns
    FROM pg_index i
    JOIN pg_class t ON t.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (i.indkey)
    WHERE n.nspname = 'public' AND t.relname = ${table} AND i.indisunique
    GROUP BY i.indexrelid
  `;
  return rows.some((row) => JSON.stringify(row.columns ?? []) === JSON.stringify(expected));
}

async function hasForeignKey(client: SqlClient, table: string, foreignKey: ForeignKeyPlan): Promise<boolean> {
  const expected = [...foreignKey.columns].sort();
  const rows = await client<{ columns: string[] | null; foreign_table: string }[]>`
    SELECT ft.relname AS foreign_table,
           array_agg(src.attname ORDER BY src.attname) AS columns
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_class ft ON ft.oid = c.confrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN LATERAL unnest(c.conkey) AS ck(attnum) ON true
    JOIN pg_attribute src ON src.attrelid = t.oid AND src.attnum = ck.attnum
    WHERE n.nspname = 'public' AND t.relname = ${table} AND c.contype = 'f'
    GROUP BY c.oid, ft.relname
  `;
  return rows.some(
    (row) => row.foreign_table === foreignKey.foreignTable && JSON.stringify(row.columns ?? []) === JSON.stringify(expected)
  );
}

async function applyConstraint(client: SqlClient, statement: string) {
  try {
    await client.unsafe(statement);
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "42710" || code === "42P07" || code === "23505") return;
    throw error;
  }
}

async function addMissingColumns(client: SqlClient, table: string, statements: string[]) {
  for (const statement of statements) {
    try {
      await client.unsafe(statement);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      const nullable = statement.replace(/ NOT NULL(?!.*NOT NULL)/, "");
      if (code === "23502" && nullable !== statement) {
        await client.unsafe(nullable);
        console.warn(`Added a column on ${table} as nullable because existing rows have no value yet.`);
        continue;
      }
      throw error;
    }
  }
}

async function columnsMissingDefault(client: SqlClient, table: string): Promise<Set<string>> {
  const rows = await client<{ column_name: string; column_default: string | null }[]>`
    SELECT column_name, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
  `;
  return new Set(rows.filter((row) => row.column_default == null).map((row) => row.column_name));
}

async function ensureColumnDefaults(client: SqlClient, table: string, defaults: ColumnDefaultPlan[]) {
  if (defaults.length === 0) return;
  const missing = await columnsMissingDefault(client, table);
  for (const item of defaults) {
    if (!missing.has(item.column)) continue;
    await client.unsafe(setDefaultSql(table, item.column, item.defaultSql));
  }
}

async function ensureConstraints(client: SqlClient, table: string, uniques: UniquePlan[], foreignKeys: ForeignKeyPlan[]) {
  for (const unique of uniques) {
    if (unique.columns.length === 0) continue;
    if (await hasUnique(client, table, unique.columns)) continue;
    await applyConstraint(client, uniqueConstraintSql(table, unique));
  }
  for (const foreignKey of foreignKeys) {
    if (foreignKey.columns.length === 0) continue;
    if (await hasForeignKey(client, table, foreignKey)) continue;
    await applyConstraint(client, foreignKeySql(table, foreignKey));
  }
}

function errorCode(error: unknown): string {
  return error && typeof error === "object" && "code" in error ? String(error.code) : "";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function assertDatabaseConnection() {
  try {
    await sqlClient`SELECT 1`;
  } catch (error) {
    const code = errorCode(error);
    const message = errorMessage(error);
    if (code === "28P01" || message.toLowerCase().includes("password authentication failed")) {
      throw new Error("Database login failed. Check the username and password in DATABASE_URL.");
    }
    if (code === "3D000") {
      throw new Error("The database named in DATABASE_URL does not exist. Create it, then start the API again.");
    }
    throw new Error(`Could not connect to Postgres. ${message}`);
  }
}

async function enableVectorExtension(): Promise<boolean> {
  try {
    await sqlClient.unsafe("CREATE EXTENSION IF NOT EXISTS vector");
    return true;
  } catch (error) {
    console.warn(
      `pgvector is not available, so job suggestions and resume similarity stay off. The rest of the API will start. ${errorMessage(error)}`
    );
    return false;
  }
}

/**
 * The job suggestion tables (schema job_suggestor) are managed only by their
 * Drizzle migrations, never by the additive sync below.
 */
async function ensureJobSuggestorSchema(vectorReady: boolean) {
  if (!vectorReady) {
    console.warn("Job suggestions stay off: they need pgvector.");
    return;
  }
  try {
    await runJobMigrations(process.env.DATABASE_URL as string);
  } catch (error) {
    console.warn(`Job suggestion migrations failed, so job suggestions stay off. ${errorMessage(error)}`);
  }
}

async function ensureVectorIndex(client: SqlClient) {
  const exists = await tableExists(client, "resume_embeddings");
  if (!exists) return;
  try {
    await client.unsafe(
      `CREATE INDEX IF NOT EXISTS resume_embeddings_embedding_hnsw
       ON resume_embeddings USING hnsw (embedding vector_cosine_ops)`
    );
  } catch (error) {
    console.warn(
      "pgvector search index was not created. Similarity search still works by scanning the embeddings table.",
      errorMessage(error)
    );
  }
}

/**
 * Additive schema sync. Creates missing tables, columns, unique keys, and foreign keys
 * from the Drizzle schema. It does not drop columns or tables.
 */
export async function ensureDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Set it in backend/.env before starting the API.");
  }

  await assertDatabaseConnection();
  const vectorReady = await enableVectorExtension();
  await ensureJobSuggestorSchema(vectorReady);

  // Additive columns for lossless parsing, custom sections, and bullet points
  try {
    await sqlClient.unsafe(`
      ALTER TABLE resumes ADD COLUMN IF NOT EXISTS custom_sections jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE resumes ADD COLUMN IF NOT EXISTS unmatched_text jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE resumes ADD COLUMN IF NOT EXISTS detected_order jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE experiences ADD COLUMN IF NOT EXISTS bullet_points jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE experiences ADD COLUMN IF NOT EXISTS employment_type varchar(50);
      ALTER TABLE projects ADD COLUMN IF NOT EXISTS bullet_points jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE sessions ADD COLUMN IF NOT EXISTS refresh_token_hash varchar(64);
      ALTER TABLE sessions ADD COLUMN IF NOT EXISTS previous_refresh_token_hash varchar(64);
      ALTER TABLE sessions ADD COLUMN IF NOT EXISTS refresh_expires_at timestamp;
    `);
  } catch (error) {
    console.warn("Notice: ensureDatabase additive columns check:", errorMessage(error));
  }

  let createdTables = 0;
  let addedColumns = 0;

  const plans = schemaTables
    .map((table) => planTable(table))
    .filter((plan) => vectorReady || plan.name !== "resume_embeddings");

  for (const plan of plans) {
    const before = (await tableExists(sqlClient, plan.name)) ? await columnNames(sqlClient, plan.name) : new Set<string>();
    if (before.size === 0) {
      await sqlClient.unsafe(plan.createSql);
      createdTables += 1;
    } else {
      const missingStatements = plan.columnItems
        ? plan.columnItems.filter((c) => !before.has(c.name)).map((c) => c.addSql)
        : plan.addColumnSql;
      if (missingStatements.length > 0) {
        await addMissingColumns(sqlClient, plan.name, missingStatements);
        const after = await columnNames(sqlClient, plan.name);
        addedColumns += Math.max(0, after.size - before.size);
      }
    }
    await ensureColumnDefaults(sqlClient, plan.name, plan.defaults);
  }

  for (const plan of plans) {
    await ensureConstraints(sqlClient, plan.name, plan.uniques, plan.foreignKeys);
  }

  if (vectorReady) await ensureVectorIndex(sqlClient);
  console.log(`Database schema is ready (${createdTables} tables created, ${addedColumns} columns added).`);
}
