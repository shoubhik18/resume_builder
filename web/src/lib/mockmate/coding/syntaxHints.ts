import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { linter, type Diagnostic } from "@codemirror/lint";
import type { EditorState, Extension } from "@codemirror/state";

/**
 * Light syntax hints for the coding editor (CODE-4).
 *
 * The editor's own parser marks code it cannot read as error nodes. Those become warnings with a
 * soft message, shown while the student types. They are guidance only: the parsers are forgiving and
 * can miss errors (SQL especially), so a hint never blocks Run or Submit, and real syntax and
 * runtime errors still come from running the code.
 */

export const SYNTAX_HINT_MESSAGE = "Possible syntax error here";

/** A broken file can have hundreds of error nodes; a screenful of warnings is already too many. */
const MAX_PROBLEMS = 20;

/** How long the parser may work to finish the tree before the hints use the partial one. */
const PARSE_BUDGET_MS = 200;

export function findSyntaxProblems(state: EditorState): Diagnostic[] {
  const length = state.doc.length;
  if (length === 0 || !state.doc.toString().trim()) return [];

  const tree = ensureSyntaxTree(state, length, PARSE_BUDGET_MS) ?? syntaxTree(state);
  const problems: Diagnostic[] = [];
  tree.iterate({
    enter(node) {
      if (problems.length >= MAX_PROBLEMS) return false;
      if (!node.type.isError) return;
      let { from, to } = node;
      if (from === to) {
        // The parser reports a missing token as an empty range, which would draw nothing.
        if (to < length) to = from + 1;
        else if (from > 0) from -= 1;
      }
      problems.push({ from, to, severity: "warning", message: SYNTAX_HINT_MESSAGE });
      return false; // Anything inside an error is part of the same problem.
    },
  });
  return problems;
}

/** The hints as an editor extension. Checking waits for a short pause in typing. */
export const syntaxHints: Extension = linter((view) => findSyntaxProblems(view.state), {
  delay: 600,
});
