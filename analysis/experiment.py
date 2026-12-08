"""Reproduce the two DBSCAN fits and per-field comparison from the derived cache."""
from collections import Counter
import hashlib
import itertools
import json
from pathlib import Path
from statistics import mean

import numpy as np
from sklearn.cluster import DBSCAN

ROOT = Path(__file__).resolve().parents[1]
# Fixed before held-out evaluation. eps=1 in scaled feature space.
SPACE_PC = (0.75, 1.0, 1.5, 2.0, 3.0, 4.0)
MOTION_KMS = (0.5, 1.0, 1.5, 2.5)
MIN_SAMPLES = 6


def predict(field, spatial_pc, motion_kms):
    coord = np.array([s[1:4] for s in field["stars"]]) / spatial_pc
    if motion_kms:
        mu = np.array([s[4:6] for s in field["stars"]])
        # A constant angular-motion scale for each field at its nominal distance.
        coord = np.column_stack((coord, mu * (4.74047 / field["plx"]) / motion_kms))
    labels = DBSCAN(eps=1, min_samples=MIN_SAMPLES, algorithm="kd_tree").fit_predict(coord)
    counts = Counter(label for label in labels if label >= 0)
    # Label-free matching: the largest non-noise component in the targeted cone.
    largest = max(counts, key=lambda label: (counts[label], -label)) if counts else None
    return [int(i) for i, label in enumerate(labels) if label == largest]


def score(field, indices):
    reference = {i for i, row in enumerate(field["stars"]) if row[-1]}
    estimated = set(indices)
    tp = len(reference & estimated)
    return dict(reference=len(reference), estimated=len(estimated), recovered=tp,
                extra=len(estimated-reference), missed=len(reference-estimated),
                precision=tp/len(estimated) if estimated else 0,
                recall=tp/len(reference) if reference else 0,
                f1=2*tp/(len(estimated)+len(reference)) if estimated or reference else 0,
                jaccard=tp/len(estimated|reference) if estimated or reference else 0)


def tune(training, model):
    scales = (None,) if model == "position" else MOTION_KMS
    trials = []
    for pc, kms in itertools.product(SPACE_PC, scales):
        f1 = [score(f, predict(f, pc, kms))["f1"] for f in training]
        trials.append(dict(pc=pc, kms=kms, meanF1=mean(f1)))
    # Ties retain the first (smallest) scales in the predeclared grid.
    return max(trials, key=lambda t: t["meanF1"]), trials


def run():
    data = (ROOT / "data/sample.json").read_bytes()
    fields = json.loads(data)["fields"]
    result = dict(sampleSHA256=hashlib.sha256(data).hexdigest(), minSamples=MIN_SAMPLES,
                  tuning={}, selected={}, fields={field["key"]: {} for field in fields}, heldOut={})
    for model in ["position", "motion"]:
        best, trials = tune([f for f in fields if f["split"] == "tuning"], model)
        result["selected"][model], result["tuning"][model] = best, trials
        for field in fields:
            indices = predict(field, best["pc"], best["kms"])
            metrics = score(field, indices)
            result["fields"][field["key"]][model] = dict(indices=indices, metrics=metrics)
            print(field["name"], model, {k:round(v,3) for k,v in metrics.items()})
        result["heldOut"][model] = mean(result["fields"][f["key"]][model]["metrics"]["f1"]
                                        for f in fields if f["split"] == "held-out")
    # Sensitivity check: add motion while holding the baseline positional scale fixed.
    pc = result["selected"]["position"]["pc"]
    fixed = max((t for t in result["tuning"]["motion"] if t["pc"] == pc), key=lambda t: t["meanF1"])
    result["fixedScale"] = dict(selected=fixed, fields={
        f["key"]: score(f, predict(f, pc, fixed["kms"])) for f in fields})
    (ROOT / "data/results.json").write_text(json.dumps(result, separators=(",",":"))+"\n")


if __name__ == "__main__":
    run()
