import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import { is, SQL } from "drizzle-orm";

export type UniquePlan = { name: string; columns: string[] };
export type ForeignKeyPlan = {
  name: string;
  columns: string[];
  foreignTable: string;
  foreignColumns: string[];
  onDelete?: string;
  onUpdate?: string;
};

export type ColumnDefaultPlan = { column: string; defaultSql: string };
export type ColumnItem = { name: string; addSql: string };

export type TablePlan = {
  name: string;
  createSql: string;
  addColumnSql: string[];
  columnItems: ColumnItem[];
  defaults: ColumnDefaultPlan[];
  uniques: UniquePlan[];
  foreignKeys: ForeignKeyPlan[];
};

const SAFE_DEFAULT =
  /^(?:true|false|null|-?\d+(?:\.\d+)?|[a-z_][a-z0-9_]*\(\)|'(?:[^']|'')*')$/i;

function quoteIdent(name: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Refusing to interpolate unsafe SQL identifier: ${name}`);
  }
  return `"${name}"`;
}

function assertSqlType(type: string): string {
  if (!/^[a-zA-Z0-9_(), ]+$/.test(type)) {
    throw new Error(`Refusing to interpolate unsafe SQL type: ${type}`);
  }
  return type;
}

function renderSql(value: SQL): string {
  return value.queryChunks
    .map((chunk) => {
      if (is(chunk, SQL)) return renderSql(chunk);
      if (chunk && typeof chunk === "object" && "value" in chunk) {
        const inner = (chunk as { value: unknown }).value;
        if (Array.isArray(inner) && inner.every((part) => typeof part === "string")) {
          return inner.join("");
        }
        if (typeof inner === "string") return `'${inner.replace(/'/g, "''")}'`;
        if (typeof inner === "number" || typeof inner === "boolean") return String(inner);
        if (inner === null) return "null";
      }
      throw new Error("Unsupported SQL default while syncing the database schema.");
    })
    .join("");
}

function literalDefault(value: unknown): string | null {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return `'${value.replace(/'/g, "''")}'`;
  return null;
}

function assertDefaultSql(rendered: string, columnName: string): string {
  if (!SAFE_DEFAULT.test(rendered) || rendered.includes("--") || rendered.includes(";")) {
    throw new Error(`Refusing to interpolate unsafe column default on ${columnName}: ${rendered}`);
  }
  return rendered;
}

function renderDefault(column: PgColumn): string | null {
  if (!column.hasDefault || column.default == null) return null;
  const rendered = is(column.default, SQL) ? renderSql(column.default).trim() : literalDefault(column.default);
  if (!rendered) return null;
  return assertDefaultSql(rendered, column.name);
}

export function setDefaultSql(table: string, column: string, defaultSql: string): string {
  assertDefaultSql(defaultSql, column);
  return `ALTER TABLE ${quoteIdent(table)} ALTER COLUMN ${quoteIdent(column)} SET DEFAULT ${defaultSql}`;
}

export function columnDdl(column: PgColumn, options?: { primaryKey?: boolean }): string {
  const parts = [`${quoteIdent(column.name)} ${assertSqlType(column.getSQLType())}`];
  if (options?.primaryKey ?? column.primary) parts.push("PRIMARY KEY");
  const defaultSql = renderDefault(column);
  if (defaultSql) parts.push(`DEFAULT ${defaultSql}`);
  if (column.notNull) parts.push("NOT NULL");
  return parts.join(" ");
}

function readColumns(value: unknown): string[] {
  if (!value || typeof value !== "object" || !("columns" in value)) return [];
  const columns = (value as { columns?: Array<{ name?: string }> }).columns ?? [];
  return columns.map((column) => column.name).filter((name): name is string => Boolean(name));
}

export function planTable(table: PgTable): TablePlan {
  const config = getTableConfig(table);
  const columnSql = config.columns.map((column) => columnDdl(column));
  const createSql = `CREATE TABLE IF NOT EXISTS ${quoteIdent(config.name)} (\n  ${columnSql.join(",\n  ")}\n)`;
  const columnItems = config.columns.map((column) => ({
    name: column.name,
    addSql: `ALTER TABLE ${quoteIdent(config.name)} ADD COLUMN IF NOT EXISTS ${columnDdl(column, { primaryKey: false })}`,
  }));
  const addColumnSql = columnItems.map((c) => c.addSql);
  const defaults: ColumnDefaultPlan[] = config.columns.flatMap((column) => {
    const defaultSql = renderDefault(column);
    return defaultSql ? [{ column: column.name, defaultSql }] : [];
  });

  const uniques: UniquePlan[] = [
    ...config.columns
      .filter((column) => column.isUnique)
      .map((column) => ({
        name: column.uniqueName ?? `${config.name}_${column.name}_key`,
        columns: [column.name],
      })),
    ...config.uniqueConstraints.map((constraint) => {
      const columns = readColumns(constraint);
      const explicitName = "name" in constraint && typeof constraint.name === "string" ? constraint.name : undefined;
      return {
        name: explicitName ?? `${config.name}_${columns.join("_")}_key`,
        columns,
      };
    }),
  ];

  const foreignKeys: ForeignKeyPlan[] = config.foreignKeys.map((constraint) => {
    const reference = constraint.reference();
    const columns = reference.columns.map((column) => column.name);
    const foreignColumns = reference.foreignColumns.map((column) => column.name);
    const foreignTable = getTableConfig(reference.foreignTable).name;
    return {
      name: reference.name ?? constraint.getName(),
      columns,
      foreignTable,
      foreignColumns,
      onDelete: constraint.onDelete,
      onUpdate: constraint.onUpdate,
    };
  });

  return { name: config.name, createSql, addColumnSql, columnItems, defaults, uniques, foreignKeys };
}

export function uniqueConstraintSql(table: string, unique: UniquePlan): string {
  const columns = unique.columns.map(quoteIdent).join(", ");
  return `ALTER TABLE ${quoteIdent(table)} ADD CONSTRAINT ${quoteIdent(unique.name)} UNIQUE (${columns})`;
}

export function foreignKeySql(table: string, foreignKey: ForeignKeyPlan): string {
  const columns = foreignKey.columns.map(quoteIdent).join(", ");
  const foreignColumns = foreignKey.foreignColumns.map(quoteIdent).join(", ");
  return `ALTER TABLE ${quoteIdent(table)} ADD CONSTRAINT ${quoteIdent(foreignKey.name)} FOREIGN KEY (${columns}) REFERENCES ${quoteIdent(foreignKey.foreignTable)} (${foreignColumns})${actionClause("ON DELETE", foreignKey.onDelete)}${actionClause("ON UPDATE", foreignKey.onUpdate)}`;
}

function actionClause(prefix: string, action?: string): string {
  if (!action) return "";
  const normalized = action.toUpperCase();
  const allowed = new Set(["CASCADE", "RESTRICT", "NO ACTION", "SET NULL", "SET DEFAULT"]);
  if (!allowed.has(normalized)) {
    throw new Error(`Unsupported referential action: ${action}`);
  }
  return ` ${prefix} ${normalized}`;
}
