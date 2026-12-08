"""Render the figure directly from observational field scores and reliability bins."""

import json
from pathlib import Path
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def main():
    report = json.loads((ROOT / "data/benchmark/scores.json").read_text())
    fields = [f for f in report["fields"].values() if f["split"] == "evaluation"]
    fig, axes = plt.subplots(
        1, 2, figsize=(11, 4.8), gridspec_kw={"width_ratios": [1.25, 1]}
    )
    fig.subplots_adjust(left=0.13, right=0.965, top=0.75, bottom=0.21, wspace=0.36)
    colours = ["#146396", "#a34b29"]
    for ax in axes:
        ax.spines[["top", "right"]].set_visible(False)
        ax.tick_params(labelsize=9)
    ax = axes[0]
    for j, key in enumerate(["alfonso", "huntReffert"]):
        diffs = [
            f["scores"][key]["xd"]["f1"] - f["scores"][key]["gaussian"]["f1"]
            for f in fields
        ]
        ax.scatter(
            diffs,
            np.arange(len(fields)) + (j - 0.5) * 0.24,
            color=colours[j],
            s=38,
            marker=["o", "D"][j],
            zorder=3,
            label=["Alfonso et al.", "Hunt & Reffert"][j],
        )
    ax.axvline(0, color="#7d8791", lw=1)
    ax.set_yticks(range(len(fields)), [f["name"] for f in fields])
    ax.invert_yaxis()
    ax.grid(axis="x", color="#dce1e4", lw=0.6)
    ax.set_xlabel("F1 difference (full covariance − zero error)")
    ax.set_title("Agreement within each field", loc="left", fontsize=13, pad=12)
    ax.legend(
        loc="upper center",
        bbox_to_anchor=(0.5, -0.21),
        ncol=2,
        frameon=False,
        fontsize=9,
    )
    ax = axes[1]
    ax.plot([0, 1], [0, 1], color="#828b92", lw=1, linestyle="--")
    for j, k in enumerate(["gaussian", "xd"]):
        bins = [f["scores"]["alfonso"][k]["reliability"] for f in fields]
        nums = np.array([sum(r[i]["n"] for r in bins) for i in range(10)])
        indices = np.flatnonzero(nums)
        x = [sum(r[i]["probabilitySum"] for r in bins) / nums[i] for i in indices]
        y = [sum(r[i]["positives"] for r in bins) / nums[i] for i in indices]
        ax.plot(
            x,
            y,
            color=colours[j],
            marker=["o", "D"][j],
            ms=4,
            lw=1.3,
            label=["Zero error", "Full covariance"][j],
        )
    ax.set(
        xlim=(-0.035, 1.035),
        ylim=(-0.035, 1.035),
        xlabel="Mean predicted probability",
        ylabel="Fraction listed by Alfonso et al.",
    )
    ax.set_title("Pooled reliability", loc="left", fontsize=13, pad=12)
    ax.legend(
        loc="upper center",
        bbox_to_anchor=(0.5, -0.21),
        ncol=2,
        frameon=False,
        fontsize=9,
    )
    fig.text(
        0.045,
        0.94,
        "Do measurement errors change cluster membership?",
        fontsize=18,
        fontweight="semibold",
    )
    fig.text(
        0.045,
        0.875,
        "Gaia DR3  /  Six held-out cluster fields  /  Fixed 0.5 membership threshold",
        color="#4d5963",
        fontsize=11,
    )
    fig.savefig(
        ROOT / "outputs/Benchmark.png",
        dpi=160,
        facecolor="white",
        metadata={"Software": "Star Cluster Explorer"},
    )
    plt.close(fig)


if __name__ == "__main__":
    main()
