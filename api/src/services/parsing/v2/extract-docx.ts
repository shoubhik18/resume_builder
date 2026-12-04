import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type { RawLine } from "./types";

const xml = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: false,
  parseTagValue: false,
});

type N = Record<string, any>;
const tagOf = (n: N): string | undefined => Object.keys(n).find((k) => k !== ":@" && k !== "#text");
const kids = (n: N): N[] => {
  const t = tagOf(n);
  const v = t ? n[t] : undefined;
  return Array.isArray(v) ? v : [];
};
const attr = (n: N | undefined, k: string): string | undefined => n?.[":@"]?.[`@_${k}`];
const textOfT = (n: N) => kids(n).map((k) => k["#text"] ?? "").join("");

function collectParagraphs(nodes: N[], out: N[]) {
  for (const n of nodes) {
    const t = tagOf(n);
    if (!t || t === "mc:Fallback") continue;
    if (t === "w:p") {
      out.push(n);
      collectTextboxParagraphs(kids(n), out);
      continue;
    }
    collectParagraphs(kids(n), out);
  }
}

function collectTextboxParagraphs(nodes: N[], out: N[]) {
  for (const n of nodes) {
    const t = tagOf(n);
    if (!t || t === "mc:Fallback") continue;
    if (t === "w:txbxContent") collectParagraphs(kids(n), out);
    else collectTextboxParagraphs(kids(n), out);
  }
}

const SKIP_IN_TEXT = new Set(["w:pPr", "w:rPr", "w:txbxContent", "mc:Fallback"]);

function paragraphText(p: N): string {
  let s = "";
  const walk = (nodes: N[]) => {
    for (const n of nodes) {
      const t = tagOf(n);
      if (!t || SKIP_IN_TEXT.has(t)) continue;
      if (t === "w:t") s += textOfT(n);
      else if (t === "w:tab") s += "\t";
      else if (t === "w:br" || t === "w:cr") s += "\n";
      else walk(kids(n));
    }
  };
  walk(kids(p));
  return s;
}

function paragraphProps(p: N, listStyles: Set<string>) {
  const ppr = kids(p).find((k) => tagOf(k) === "w:pPr");
  const pk = ppr ? kids(ppr) : [];
  const find = (t: string) => pk.find((k) => tagOf(k) === t);
  const numPr = find("w:numPr");
  const numIdNode = numPr ? kids(numPr).find((k) => tagOf(k) === "w:numId") : undefined;
  const style = attr(find("w:pStyle"), "w:val");
  const isList = numPr ? attr(numIdNode, "w:val") !== "0" : !!style && listStyles.has(style);
  const ind = find("w:ind");
  const left = Number(attr(ind, "w:left") ?? attr(ind, "w:start") ?? 0) / 20;
  const hanging = Number(attr(ind, "w:hanging") ?? 0) / 20;
  return { isList, style, left: Number.isFinite(left) ? left : 0, hanging: Number.isFinite(hanging) ? hanging : 0 };
}

function runInfo(p: N) {
  const runs: { bold: boolean; size: number }[] = [];
  const walk = (nodes: N[]) => {
    for (const n of nodes) {
      const t = tagOf(n);
      if (!t || SKIP_IN_TEXT.has(t)) continue;
      if (t === "w:r") {
        const rk = kids(n);
        const text = rk.filter((k) => tagOf(k) === "w:t").map(textOfT).join("");
        if (!text.trim()) continue;
        const rpr = rk.find((k) => tagOf(k) === "w:rPr");
        const rp = rpr ? kids(rpr) : [];
        const b = rp.find((k) => tagOf(k) === "w:b");
        const bold = !!b && !["0", "false"].includes(String(attr(b, "w:val")));
        const sz = rp.find((k) => tagOf(k) === "w:sz");
        runs.push({ bold, size: sz ? Number(attr(sz, "w:val")) / 2 : 0 });
      } else walk(kids(n));
    }
  };
  walk(kids(p));
  return runs;
}

function paragraphToLines(p: N, listStyles: Set<string>): RawLine[] {
  const raw = paragraphText(p);
  if (!raw.trim()) return [];
  const props = paragraphProps(p, listStyles);
  const runs = runInfo(p);
  const headingStyle = /heading|title/i.test(props.style ?? "");
  const bold = headingStyle || (runs.length > 0 && (runs[0].bold || runs.every((r) => r.bold)));
  const size = Math.max(0, ...runs.map((r) => r.size)) || (headingStyle ? 14 : 11);
  const parts = props.isList ? [raw.replace(/\n/g, " ")] : raw.split("\n");
  return parts
    .map((t) => t.replace(/[ \u00A0]+/g, " ").replace(/ ?\t ?/g, "\t").trim())
    .filter(Boolean)
    .map((text) => ({
      text,
      bullet: props.isList ? true : null,
      x: props.left - (props.isList ? props.hanging : 0),
      textX: props.left,
      colX: 0,
      size,
      bold,
      page: 1,
      y: 0,
      lineHeight: size,
    }));
}

async function loadListStyles(zip: JSZip): Promise<Set<string>> {
  const out = new Set<string>();
  const raw = await zip.file("word/styles.xml")?.async("string");
  if (!raw) return out;
  const info = new Map<string, { basedOn?: string; num: boolean }>();
  const walk = (nodes: N[]) => {
    for (const n of nodes) {
      const t = tagOf(n);
      if (!t) continue;
      if (t === "w:style") {
        const id = attr(n, "w:styleId");
        const k = kids(n);
        const basedOn = attr(k.find((x) => tagOf(x) === "w:basedOn"), "w:val");
        const ppr = k.find((x) => tagOf(x) === "w:pPr");
        const numPr = ppr ? kids(ppr).find((x) => tagOf(x) === "w:numPr") : undefined;
        const numId = numPr ? kids(numPr).find((x) => tagOf(x) === "w:numId") : undefined;
        if (id) info.set(id, { basedOn, num: !!numPr && attr(numId, "w:val") !== "0" });
      } else walk(kids(n));
    }
  };
  walk(xml.parse(raw));
  const resolves = (id: string, depth = 0): boolean => {
    const i = info.get(id);
    if (!i || depth > 6) return false;
    return i.num || (i.basedOn ? resolves(i.basedOn, depth + 1) : false);
  };
  for (const id of info.keys()) if (resolves(id) && !/^(heading|title)/i.test(id)) out.add(id);
  return out;
}

export async function extractDocx(buffer: Buffer): Promise<{ rawLines: RawLine[]; links: string[]; pageCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) throw new Error("INVALID_DOCX");

  const listStyles = await loadListStyles(zip);
  const rawLines: RawLine[] = [];
  const seen = new Set<string>();
  const headerFiles = Object.keys(zip.files).filter((f) => /^word\/header\d*\.xml$/.test(f)).sort();
  for (const f of headerFiles) {
    const ps: N[] = [];
    collectParagraphs(xml.parse(await zip.file(f)!.async("string")), ps);
    for (const p of ps) {
      for (const l of paragraphToLines(p, listStyles)) {
        if (!seen.has(l.text)) {
          seen.add(l.text);
          rawLines.push(l);
        }
      }
    }
  }

  const body: N[] = [];
  collectParagraphs(xml.parse(docXml), body);
  for (const p of body) rawLines.push(...paragraphToLines(p, listStyles));

  const rels = (await zip.file("word/_rels/document.xml.rels")?.async("string")) ?? "";
  const links = [...rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((t) => /relationships\/hyperlink"/.test(t))
    .map((t) => t.match(/Target="([^"]+)"/)?.[1])
    .filter((u): u is string => !!u && /^(https?:|mailto:)/i.test(u))
    .map((u) => u.replace(/&amp;/g, "&"));

  return { rawLines, links, pageCount: 1 };
}
