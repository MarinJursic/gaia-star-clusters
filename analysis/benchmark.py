"""Reproduce the predeclared six-field benchmark from the offline cache."""

import gzip
import hashlib
import itertools
import json
import numpy as np
from sklearn.metrics import average_precision_score
from threadpoolctl import threadpool_limits
from deconvolution import membership
from experiment import ROOT, predict

CACHE = ROOT / "data/benchmark"
MODELS = ("position", "motion", "gaussian", "xd")


def load_field(field):
    raw = gzip.decompress((CACHE / (field["key"] + ".json.gz")).read_bytes())
    if hashlib.sha256(raw).hexdigest() != field["contentSHA256"]:
        raise ValueError("Cache checksum mismatch in " + field["name"])
    rows = json.loads(raw)
    y = np.array([[r[6], r[4], r[5]] for r in rows])
    entries = np.array([r[7:13] for r in rows])
    cov = entries[:, [0, 1, 2, 1, 3, 4, 2, 4, 5]].reshape(-1, 3, 3)
    return rows, y, cov


def evaluate(labels, probs, probabilistic=True):
    labels = np.asarray(labels, dtype=bool)
    probs = np.asarray(probs)
    group = probs >= 0.5
    tp = int(sum(group & labels))
    ref, est = int(sum(labels)), int(sum(group))
    metrics = dict(
        recovered=tp,
        reference=ref,
        estimated=est,
        missed=ref - tp,
        extra=est - tp,
        precision=tp / est if est else 0,
        recall=tp / ref if ref else 0,
        f1=2 * tp / (ref + est) if ref + est else 0,
    )
    if probabilistic:
        clipped = np.clip(probs, 1e-12, 1 - 1e-12)
        metrics.update(
            ap=float(average_precision_score(labels, probs)) if ref else None,
            brier=float(np.mean((labels - probs) ** 2)),
            logLoss=float(
                -np.where(labels, np.log(clipped), np.log1p(-clipped)).mean()
            ),
        )
        bins = np.minimum((probs * 10).astype(int), 9)
        metrics["reliability"] = [
            dict(
                n=int(sum(bins == i)),
                positives=int(sum(labels[bins == i])),
                probabilitySum=float(probs[bins == i].sum()),
            )
            for i in range(10)
        ]
    return metrics


def paired(deltas):
    d = np.array(deltas)
    # Exact empirical bootstrap distribution for six equally weighted fields.
    replicas = np.array(
        [np.mean(sample) for sample in itertools.product(d, repeat=len(d))]
    )
    sign_means = [
        abs(np.mean(d * signs)) for signs in itertools.product((-1, 1), repeat=len(d))
    ]
    return dict(
        mean=float(d.mean()),
        bootstrap95=np.percentile(replicas, [2.5, 97.5]).tolist(),
        signFlipP=float(np.mean(np.array(sign_means) >= abs(d.mean()) - 1e-14)),
        signAssignments=len(sign_means),
        bootstrapAssignments=len(replicas),
    )


def run():
    manifest = json.loads((CACHE / "manifest.json").read_text())
    context = {
        f["key"]: f
        for f in json.loads((ROOT / "data/sample.json").read_text())["fields"]
    }
    benchmark = dict(fields={}, paired={}, macro={})
    diagnostics, viewer = {}, {}
    for field in manifest["fields"]:
        key = field["key"]
        rows, y, cov = load_field(field)
        labels = {
            "alfonso": [r[-2] for r in rows],
            "huntReffert": [r[-1] for r in rows],
        }
        sample = dict(stars=rows, plx=field["plx"])
        indices = {
            k: predict(sample, *args)
            for k, args in (("position", (2, None)), ("motion", (4, 2.5)))
        }
        predictions = {}
        for k, idx in indices.items():
            predictions[k] = np.zeros(len(rows))
            predictions[k][idx] = 1
        diagnostics[key] = {}
        for k in ("gaussian", "xd"):
            predictions[k], diagnostics[key][k] = membership(
                y, cov, indices["motion"], k == "xd"
            )
        field_scores = {
            ref: {
                k: evaluate(flags, preds, k in ("gaussian", "xd"))
                for k, preds in predictions.items()
            }
            for ref, flags in labels.items()
        }
        benchmark["fields"][key] = dict(
            name=field["name"], split=field["split"], n=len(rows), scores=field_scores
        )
        if key in context:
            if [r[0] for r in rows] != [r[0] for r in context[key]["stars"]]:
                raise ValueError("Viewer and benchmark source orders differ")
            if labels["alfonso"] != [r[-1] for r in context[key]["stars"]]:
                raise ValueError("Reference flags differ")
            viewer[key] = dict(
                indices=np.flatnonzero(predictions["xd"] >= 0.5).tolist(),
                metrics=field_scores["alfonso"]["xd"],
                probabilities=predictions["xd"].round(6).tolist(),
            )
        print(
            field["name"],
            {k: round(s["f1"], 4) for k, s in field_scores["alfonso"].items()},
            diagnostics[key]["xd"]["status"],
            flush=True,
        )
    test = [f for f in benchmark["fields"].values() if f["split"] == "evaluation"]
    for ref in ("alfonso", "huntReffert"):
        benchmark["paired"][ref] = paired(
            [
                f["scores"][ref]["xd"]["f1"] - f["scores"][ref]["gaussian"]["f1"]
                for f in test
            ]
        )
        benchmark["macro"][ref] = {
            k: {
                m: float(np.mean([f["scores"][ref][k][m] for f in test]))
                for m in (
                    ["f1", "brier", "ap", "logLoss"]
                    if k in ("gaussian", "xd")
                    else ["f1"]
                )
            }
            for k in MODELS
        }
    for path, obj in [
        (CACHE / "scores.json", benchmark),
        (CACHE / "diagnostics.json", diagnostics),
        (ROOT / "data/posteriors.json", viewer),
    ]:
        path.write_text(json.dumps(obj, separators=(",", ":"), allow_nan=False) + "\n")
    print(json.dumps(benchmark["paired"], indent=2))


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        run()
