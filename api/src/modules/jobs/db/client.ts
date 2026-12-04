import { drizzle } from "drizzle-orm/postgres-js";

import { sqlClient } from "@/db";

import * as schema from "./schema.js";

/**
 * Drizzle instance for the job_suggestor tables. It shares GetHired's
 * postgres-js pool; the schema object is only here so `db.query.*`
 * (relational queries) can see the job tables.
 */
export const db = drizzle(sqlClient, { schema });
