import { api } from "../api";
import type { CodingQuestion } from "../interview/interviewApi";
import { INTERVIEW_TYPES } from "../interview/types";
import { CODING_LANGUAGES, type CodingLanguage } from "./languages";

/**
 * The coding round's two requests and the helpers that read a problem (CODE-5 to CODE-7).
 *
 * `runCode` and `submitCode` keep the request bodies of the old app. A submit response also carries
 * a score and feedback; they are deliberately not part of `CodingNextResult`, so nothing in the room
 * can show them. They are for the report.
 */

export interface RunResult {
  output?: string | null;
  error?: string | null;
  /** Seconds. */
  execution_time?: number | null;
  exit_code?: number | null;
}

export interface RunCodeBody {
  session_id: string;
  code: string;
  language: CodingLanguage;
  input: string;
  /** The tables a SQL problem's query runs against. Only sent for SQL. */
  sql_setup?: string;
}

export function runCode(body: RunCodeBody): Promise<RunResult> {
  return api<RunResult>("/api/v1/interview/coding/run", { method: "POST", body, timeoutMs: 20000 });
}

/** A language is `false` when this server cannot run it. A language left out is taken as runnable. */
export type LanguageAvailability = Partial<Record<CodingLanguage, boolean>>;

/** Which languages the server can run. Only a plain `false` counts: anything unclear is taken as runnable. */
export async function fetchLanguageAvailability(): Promise<LanguageAvailability> {
  const data = await api<{ languages?: Record<string, unknown> }>("/api/v1/interview/coding/languages", {
    timeoutMs: 8000,
  });
  const result: LanguageAvailability = {};
  for (const language of CODING_LANGUAGES) {
    if (data?.languages?.[language] === false) result[language] = false;
  }
  return result;
}

/** The language a problem is in, when it is one in particular. Today that is SQL. */
export function questionLanguage(question: CodingQuestion): CodingLanguage | null {
  const language = question.language;
  return CODING_LANGUAGES.find((candidate) => candidate === language) ?? null;
}

/** The CREATE and INSERT statements behind a SQL problem, or "" for any other. */
export function tableSetup(question: CodingQuestion): string {
  return typeof question.table_setup === "string" ? question.table_setup.trim() : "";
}

export interface SqlTable {
  name: string;
  columns: string[];
  rows: string[][];
}

/** Splits at `separator` where it is not inside quotes or brackets. */
function splitTopLevel(source: string, separator: string): string[] {
  const parts: string[] = [];
  let quote = "";
  let depth = 0;
  let start = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "'" || char === '"' || char === "`") {
      quote = char;
    } else if (char === "(") {
      depth++;
    } else if (char === ")") {
      depth--;
    } else if (char === separator && depth === 0) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

function unquoteName(name: string): string {
  return name.trim().replace(/^["'`[]|["'`\]]$/g, "");
}

function cellValue(value: string): string {
  const trimmed = value.trim();
  return /^'.*'$/s.test(trimmed) ? trimmed.slice(1, -1).replace(/''/g, "'") : trimmed;
}

const TABLE_CONSTRAINT = /^(primary\s+key|foreign\s+key|unique|check|constraint)\b/i;

/**
 * The tables a SQL problem's CREATE and INSERT statements describe, to show as tables instead of as the statements.
 * Statements it cannot read are left out, so a setup it cannot read at all gives an empty list.
 */
export function parseTableSetup(setup: string): SqlTable[] {
  const tables = new Map<string, SqlTable>();
  for (const statement of splitTopLevel(setup, ";")) {
    const create = /^create\s+(?:temp(?:orary)?\s+)?table\s+(?:if\s+not\s+exists\s+)?([^\s(]+)\s*\(/i.exec(statement);
    if (create) {
      const name = unquoteName(create[1]!);
      const body = statement.slice(create[0].length, statement.lastIndexOf(")"));
      const columns = splitTopLevel(body, ",")
        .filter((part) => !TABLE_CONSTRAINT.test(part))
        .map((part) => unquoteName(part.split(/\s+/)[0]!));
      tables.set(name.toLowerCase(), { name, columns, rows: [] });
      continue;
    }
    const insert = /^insert\s+(?:or\s+\w+\s+)?into\s+([^\s(]+)\s*(?:\(([^)]*)\))?\s*values\s*(.*)$/is.exec(statement);
    if (insert) {
      const name = unquoteName(insert[1]!);
      const table = tables.get(name.toLowerCase()) ?? { name, columns: [], rows: [] };
      tables.set(name.toLowerCase(), table);
      const listed = insert[2] ? insert[2].split(",").map(unquoteName) : [];
      const tuples = splitTopLevel(insert[3]!, ",").map((tuple) =>
        splitTopLevel(tuple.replace(/^\(|\)$/g, ""), ",").map(cellValue),
      );
      if (table.columns.length === 0) {
        table.columns = listed.length > 0 ? listed : (tuples[0] ?? []).map((_, index) => `column ${index + 1}`);
      }
      for (const tuple of tuples) {
        // A row that names its columns is put under the table's own columns.
        table.rows.push(
          listed.length > 0 && listed.join() !== table.columns.join()
            ? table.columns.map((column) => tuple[listed.indexOf(column)] ?? "NULL")
            : tuple,
        );
      }
    }
  }
  return [...tables.values()].filter((table) => table.columns.length > 0);
}

export type SqlResult =
  | { kind: "rows"; columns: string[]; rows: string[][] }
  | { kind: "message"; text: string }
  | { kind: "error"; text: string };

/**
 * A SQL run answers with JSON: one entry per statement, holding its columns and rows, a message or an error.
 * This reads it so the answer can be shown as a table. Anything else gives null, and is shown as the text it is.
 */
export function parseSqlResults(output: string): SqlResult[] | null {
  let data: unknown;
  try {
    data = JSON.parse(output);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) return null;
  const results: SqlResult[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") return null;
    const { columns, rows, message, error } = item as Record<string, unknown>;
    if (Array.isArray(columns) && Array.isArray(rows)) {
      results.push({
        kind: "rows",
        columns: columns.map((column) => String(column)),
        rows: rows.map((row) => (Array.isArray(row) ? row : []).map((cell) => (cell === null ? "NULL" : text(cell)))),
      });
    } else if (typeof error === "string") {
      results.push({ kind: "error", text: error });
    } else if (typeof message === "string") {
      results.push({ kind: "message", text: message });
    } else {
      return null;
    }
  }
  return results;
}

export interface SubmitCodeBody {
  solution: string;
  programming_language: CodingLanguage;
  previous_question: CodingQuestion;
}

export interface CodingNextResult {
  question?: CodingQuestion | null;
  question_number?: number;
  total_questions?: number;
  interview_completed: boolean;
}

export function submitCode(sessionId: string, body: SubmitCodeBody): Promise<CodingNextResult> {
  return api<CodingNextResult>(INTERVIEW_TYPES.coding.next(sessionId), {
    method: "POST",
    body,
    timeoutMs: 120000,
  });
}

export interface Example {
  input: string;
  output: string;
  explanation?: string;
}

/** Strings stay as they are; numbers, lists and objects are shown as JSON. */
function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined || value === null) return "";
  return JSON.stringify(value);
}

function asExample(item: unknown): Example | null {
  if (!item || typeof item !== "object") return null;
  const { input, query, output, explanation } = item as Record<string, unknown>;
  // A SQL example gives the query it shows instead of an input.
  const example: Example = { input: text(input ?? query), output: text(output) };
  if (typeof explanation === "string" && explanation) example.explanation = explanation;
  return example;
}

/** The examples of a problem, or its first two test cases when it has no examples (CODE-6). */
export function problemExamples(question: CodingQuestion): Example[] {
  const list = (value: unknown) =>
    (Array.isArray(value) ? value : []).map(asExample).filter((e): e is Example => e !== null);
  const examples = list(question.examples);
  return examples.length > 0 ? examples : list(question.test_cases).slice(0, 2);
}

export function problemText(question: CodingQuestion): string {
  return text(question.problem) || text(question.question);
}

/** Constraints arrive as one string or a list of strings. */
export function constraintLines(question: CodingQuestion): string[] {
  const { constraints } = question;
  const lines = Array.isArray(constraints) ? constraints.map(text) : [text(constraints)];
  return lines.map((line) => line.trim()).filter(Boolean);
}
