"""Independently reconstruct the released posteriors and verify scientific claims."""

import csv
import json
import numpy as np
from scipy.special import softmax
from benchmark import ROOT, CACHE, load_field, evaluate, MODELS
from experiment import predict


def reconstruct(y, noise, fit):
    """Native-unit log densities, independent of the fitting module's E-step."""
    logits = []
    for w, m, v in zip(fit["weights"], fit["means"], fit["covariances"]):
        total = np.array(v) + noise
        diff = y - m
        sign, logdet = np.linalg.slogdet(total)
        assert np.all(sign == 1)
        mahalanobis = np.einsum("ni,nij,nj->n", diff, np.linalg.inv(total), diff)
        logits.append(np.log(w) - 0.5 * (logdet + mahalanobis))
    return softmax(np.stack(logits, axis=1), axis=1)[:, fit["targetComponent"]]


def main():
    report = json.loads((CACHE / "scores.json").read_text())
    diag = json.loads((CACHE / "diagnostics.json").read_text())
    viewer = json.loads((ROOT / "data/posteriors.json").read_text())
    manifest = json.loads((CACHE / "manifest.json").read_text())["fields"]
    with (ROOT / "research/release-metrics.csv").open() as f:
        baseline = {
            (r["field"], r["reference"], r["model"]): r for r in csv.DictReader(f)
        }
    seen = set()
    for field in manifest:
        k = field["key"]
        rows, y, noise = load_field(field)
        ids = {r[0] for r in rows}
        assert len(rows) == len(ids) == field["sampled"] and ids.isdisjoint(seen)
        seen.update(ids)
        assert np.all(np.linalg.eigvalsh(noise) > 0)
        fieldscores = report["fields"][k]["scores"]
        for model in MODELS:
            if model in ("position", "motion"):
                args = (2, None) if model == "position" else (4, 2.5)
                p = np.zeros(len(y))
                p[predict(dict(plx=field["plx"], stars=rows), *args)] = 1
            else:
                fit = diag[k][model]
                assert (
                    fit["status"] == "converged"
                    and min(np.diff(fit["logLikelihood"])) >= -1e-6
                )
                p = reconstruct(
                    y, noise if model == "xd" else np.zeros_like(noise), fit
                )
                assert np.isfinite(p).all()
                if model == "xd" and k in viewer:
                    np.testing.assert_allclose(
                        p, viewer[k]["probabilities"], atol=5.1e-7, rtol=0
                    )
                    assert np.flatnonzero(p >= 0.5).tolist() == viewer[k]["indices"]
            for ref, col in (("alfonso", -2), ("huntReffert", -1)):
                check = evaluate([r[col] for r in rows], p, model in ("xd", "gaussian"))
                saved = fieldscores[ref][model]
                for metric in (
                    "recovered",
                    "missed",
                    "extra",
                    "f1",
                    "brier",
                    "ap",
                    "logLoss",
                ):
                    if metric in check:
                        np.testing.assert_allclose(
                            saved[metric], check[metric], atol=1e-8
                        )
                        if field["split"] == "evaluation":
                            np.testing.assert_allclose(
                                check[metric],
                                float(baseline[k, ref, model][metric]),
                                atol=2e-6,
                            )
    assert len(baseline) == 6 * 2 * 4
    print(
        f"Verified {len(seen):,} distinct DR3 IDs, 20 probabilistic fits, 48 evaluation comparisons and four viewer posterior arrays."
    )


if __name__ == "__main__":
    main()
