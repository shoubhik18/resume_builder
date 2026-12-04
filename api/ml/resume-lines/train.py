"""Train the resume line classifier offline and export it to ONNX for the Node API.

    python -m venv .venv
    .venv/Scripts/pip install -r requirements.txt   (Windows; use .venv/bin/pip elsewhere)
    .venv/Scripts/python train.py data/lines.jsonl ../../models/resume-lines

Input rows come from `npm run parser:export-lines` and look like
{"x": [290 floats], "y": "bullet", "text": "...", "source": "..."}.

The model is a class-balanced softmax regression written in NumPy, so training needs only numpy and onnx.
The output directory receives model.onnx, labels.json, and report.txt. Point the API at it with
RESUME_LOCAL_MODEL=true (default path models/resume-lines/model.onnx) or RESUME_LOCAL_MODEL=<path to model.onnx>.
"""

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

FEATURE_DIM = 290
LABELS = ["heading", "contact", "summary", "entry_header", "bullet", "tech", "skill", "other"]


def load(path: Path):
    xs, ys, groups = [], [], []
    with path.open(encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            row = json.loads(line)
            if len(row["x"]) != FEATURE_DIM:
                raise SystemExit(f"Expected {FEATURE_DIM} features, got {len(row['x'])}. Re-export with the current API code.")
            xs.append(row["x"])
            ys.append(LABELS.index(row["y"]))
            groups.append(row.get("source", ""))
    return np.asarray(xs, dtype=np.float32), np.asarray(ys), np.asarray(groups)


def softmax(z):
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def fit(x, y, epochs=600, lr=0.5, l2=1e-3):
    n, d = x.shape
    k = len(LABELS)
    counts = np.bincount(y, minlength=k).astype(np.float32)
    weights = np.where(counts > 0, n / (np.count_nonzero(counts) * np.maximum(counts, 1)), 0.0)[y]
    onehot = np.eye(k, dtype=np.float32)[y]
    w = np.zeros((d, k), dtype=np.float32)
    b = np.zeros(k, dtype=np.float32)
    for _ in range(epochs):
        grad = (softmax(x @ w + b) - onehot) * weights[:, None] / n
        w -= lr * (x.T @ grad + l2 * w)
        b -= lr * grad.sum(axis=0)
    return w, b


def report(y_true, y_pred):
    lines = [f"{'label':<14}{'precision':>10}{'recall':>10}{'support':>10}"]
    for i, label in enumerate(LABELS):
        support = int((y_true == i).sum())
        if support == 0 and not (y_pred == i).any():
            continue
        tp = int(((y_pred == i) & (y_true == i)).sum())
        precision = tp / max(int((y_pred == i).sum()), 1)
        recall = tp / max(support, 1)
        lines.append(f"{label:<14}{precision:>10.2f}{recall:>10.2f}{support:>10}")
    lines.append(f"accuracy {float((y_true == y_pred).mean()):.3f} over {len(y_true)} lines")
    return "\n".join(lines) + "\n"


def held_out_report(x, y, groups):
    resumes = np.unique(groups)
    if len(resumes) < 5:
        return "Too few resumes for a held-out report; trained on everything.\n"
    rng = np.random.default_rng(7)
    test = set(rng.choice(resumes, size=max(1, len(resumes) // 5), replace=False))
    mask = np.array([g in test for g in groups])
    w, b = fit(x[~mask], y[~mask])
    return f"Held out {len(test)} of {len(resumes)} resumes\n" + report(y[mask], (x[mask] @ w + b).argmax(axis=1))


def export(w, b, path: Path):
    graph = helper.make_graph(
        [
            helper.make_node("MatMul", ["features", "W"], ["logits_raw"]),
            helper.make_node("Add", ["logits_raw", "B"], ["logits"]),
            helper.make_node("Softmax", ["logits"], ["probabilities"], axis=1),
        ],
        "resume_lines",
        [helper.make_tensor_value_info("features", TensorProto.FLOAT, [None, FEATURE_DIM])],
        [helper.make_tensor_value_info("probabilities", TensorProto.FLOAT, [None, len(LABELS)])],
        [numpy_helper.from_array(w.astype(np.float32), "W"), numpy_helper.from_array(b.astype(np.float32), "B")],
    )
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 8
    onnx.checker.check_model(model)
    path.write_bytes(model.SerializeToString())


def main():
    if len(sys.argv) < 3:
        raise SystemExit("usage: python train.py <lines.jsonl> <output dir>")
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    x, y, groups = load(data)
    print(f"{len(y)} lines from {len(set(groups))} resume(s). Labels: {dict(Counter(LABELS[i] for i in y))}")
    if len(set(y)) < 2:
        raise SystemExit("Need at least two labels to train.")

    held = held_out_report(x, y, groups)
    print(held)
    w, b = fit(x, y)
    print("Training set\n" + report(y, (x @ w + b).argmax(axis=1)))

    out.mkdir(parents=True, exist_ok=True)
    export(w, b, out / "model.onnx")
    (out / "labels.json").write_text(json.dumps(LABELS), encoding="utf-8")
    (out / "report.txt").write_text(held, encoding="utf-8")
    print(f"Wrote {out / 'model.onnx'}")


if __name__ == "__main__":
    main()
