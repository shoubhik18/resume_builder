import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/config/env";

const connectionString = env.databaseUrl || "postgres://127.0.0.1:5432/resume_builder";

export const sqlClient = postgres(connectionString, {
  max: 10,
  onnotice: () => {}, // Suppress benign PostgreSQL notices (e.g. column already exists) from polluting console
});

export const db = drizzle(sqlClient);