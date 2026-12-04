/**
 * The AI's written feedback arrives as one string: sections that each start with an emoji and a heading in
 * capitals ("✅ CORRECTNESS:", "💡 IMPROVEMENTS:" ...), with bullets under some of them. Shown as it is, it runs
 * together into one paragraph. This turns it into sections a page can lay out.
 *
 * It copes with the line breaks being there or not: pasted or stored text sometimes has everything on one line.
 * It only reads text. Nothing here ever becomes markup.
 */

export type FeedbackBlock = { type: "text"; text: string } | { type: "list"; items: string[] };

export interface FeedbackSection {
  icon?: string;
  title?: string;
  blocks: FeedbackBlock[];
}

// An emoji, then the heading in capitals, then a colon: "✅ CORRECTNESS:" or "🧠 LOGIC TIP:".
const HEADING = /(\p{Extended_Pictographic}️?)\s*([A-Z][A-Z0-9 &/'’-]{1,40}?):/gu;
const BULLET = /^(?:[-•*]|\d+[.)])\s+/;
const INLINE_BULLET_START = /^[-•*]\s+\S/;

/** The lines of a section's body. When the line breaks are lost but it starts with a bullet, split at the bullets. */
function linesOf(body: string): string[] {
  if (body.includes("\n")) return body.split("\n");
  if (INLINE_BULLET_START.test(body)) return body.split(/\s+(?=[-•*]\s+\S)/);
  return [body];
}

function blocksOf(body: string): FeedbackBlock[] {
  const trimmed = body.trim();
  if (!trimmed) return [];

  const blocks: FeedbackBlock[] = [];
  let text: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (text.length) blocks.push({ type: "text", text: text.join("\n") });
    if (list.length) blocks.push({ type: "list", items: list });
    text = [];
    list = [];
  };

  for (const raw of linesOf(trimmed)) {
    const line = raw.trim();
    if (!line) {
      flush(); // a blank line ends a paragraph or a list
    } else if (BULLET.test(line)) {
      if (text.length) flush();
      list.push(line.replace(BULLET, ""));
    } else {
      if (list.length) flush();
      text.push(line);
    }
  }
  flush();
  return blocks;
}

export function parseFeedback(text: string): FeedbackSection[] {
  const source = (text ?? "").replace(/\r\n/g, "\n").trim();
  if (!source) return [];

  const headings = [...source.matchAll(HEADING)];
  // No recognisable sections: leave the text exactly as it is. The page keeps its line breaks.
  if (headings.length === 0) return [{ blocks: [{ type: "text", text: source }] }];

  const sections: FeedbackSection[] = [];
  const preface = source.slice(0, headings[0].index).trim();
  if (preface) sections.push({ blocks: blocksOf(preface) });

  headings.forEach((heading, i) => {
    const start = (heading.index ?? 0) + heading[0].length;
    const end = i + 1 < headings.length ? headings[i + 1].index : source.length;
    sections.push({ icon: heading[1], title: heading[2].trim(), blocks: blocksOf(source.slice(start, end)) });
  });
  return sections;
}
