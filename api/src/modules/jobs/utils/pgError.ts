/**
 * Postgres SQLSTATE of a failed query. Drizzle wraps driver errors in a
 * DrizzleQueryError whose `cause` holds the postgres-js error (with `code`),
 * so both levels are checked.
 */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export const PG_UNIQUE_VIOLATION = "23505";
export const PG_UNDEFINED_TABLE = "42P01";
