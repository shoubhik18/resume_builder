import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import type { Extension } from "@codemirror/state";

/** The languages the coding round offers (CODE-3). The values are what the server is sent. */
export const CODING_LANGUAGES = ["python", "javascript", "java", "cpp", "c", "sql"] as const;

export type CodingLanguage = (typeof CODING_LANGUAGES)[number];

/** What the language picker shows. */
export const LANGUAGE_LABELS: Record<CodingLanguage, string> = {
  python: "Python",
  javascript: "JavaScript",
  java: "Java",
  cpp: "C++",
  c: "C",
  sql: "SQL",
};

/** Syntax colours and the grammar behind the syntax hints. C and C++ share one grammar. */
export function languageExtension(language: CodingLanguage): Extension {
  switch (language) {
    case "python":
      return python();
    case "javascript":
      return javascript();
    case "java":
      return java();
    case "cpp":
    case "c":
      return cpp();
    case "sql":
      return sql();
  }
}
