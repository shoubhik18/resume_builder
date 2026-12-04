import fs from "node:fs";
import path from "node:path";
import type { ExtractedLine } from "../v2/types";
import { FEATURE_DIM, LINE_LABELS, lineFeatures, type LineLabel } from "./line-features";

export type LineHints = Map<number, Record<LineLabel, number>>;

type Session = { inputNames: string[]; outputNames: string[]; run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: ArrayLike<number>; dims: number[] }>> };
type Ort = { InferenceSession: { create: (p: string) => Promise<Session> }; Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown };

let loaded: Promise<{ ort: Ort; session: Session; labels: LineLabel[] } | null> | null = null;

function modelPath(): string | null {
  const flag = process.env.RESUME_LOCAL_MODEL?.trim();
  if (!flag || /^(false|off|0)$/i.test(flag)) return null;
  const p = /^(true|on|1)$/i.test(flag) ? path.resolve("models/resume-lines/model.onnx") : path.resolve(flag);
  return fs.existsSync(p) ? p : null;
}

async function load() {
  const file = modelPath();
  if (!file) return null;
  try {
    const dynamicImport = new Function("s", "return import(s)") as (s: string) => Promise<{ default?: Ort } & Ort>;
    const mod = await dynamicImport("onnxruntime-node");
    const ort = (mod.default ?? mod) as Ort;
    const session = await ort.InferenceSession.create(file);
    const labelsFile = path.join(path.dirname(file), "labels.json");
    const labels = fs.existsSync(labelsFile) ? (JSON.parse(fs.readFileSync(labelsFile, "utf8")) as LineLabel[]) : [...LINE_LABELS];
    return { ort, session, labels };
  } catch (err) {
    console.warn("[LocalResumeParser] line model unavailable:", (err as Error).message);
    return null;
  }
}

/** Label probabilities for each line from the optional trained model. Returns null when no model is installed. */
export async function predictLineHints(lines: ExtractedLine[]): Promise<LineHints | null> {
  if (!lines.length) return null;
  loaded ??= load();
  const model = await loaded;
  if (!model) return null;
  const data = new Float32Array(lines.length * FEATURE_DIM);
  lines.forEach((_, i) => data.set(lineFeatures(lines, i), i * FEATURE_DIM));
  const input = new model.ort.Tensor("float32", data, [lines.length, FEATURE_DIM]);
  const out = await model.session.run({ [model.session.inputNames[0]]: input });
  const probs = out[model.session.outputNames.find((n) => /prob/i.test(n)) ?? model.session.outputNames[model.session.outputNames.length - 1]];
  if (!probs || probs.dims.length !== 2) return null;
  const k = probs.dims[1];
  const hints: LineHints = new Map();
  lines.forEach((l, i) => {
    const row = Object.fromEntries(LINE_LABELS.map((label) => [label, 0])) as Record<LineLabel, number>;
    for (let j = 0; j < k; j++) row[model.labels[j]] = Number(probs.data[i * k + j]);
    hints.set(l.id, row);
  });
  return hints;
}

export function resetLineModelForTests() {
  loaded = null;
}
