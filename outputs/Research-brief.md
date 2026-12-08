# Does measurement uncertainty help recover a star cluster?

**Star Cluster Explorer 2.0.0 · 8 December 2026**

On six new Gaia DR3 fields, a Gaussian mixture using each star's full measurement covariance scored **0.9671 mean F1** against the Alfonso membership catalogue. The identical mixture with measurement errors set to zero scored **0.9716**. Switching the reference to Hunt & Reffert changed the sign of that small difference. Neither comparison establishes a general membership advantage from adding covariance.

![Paired field differences and pooled probability reliability](Benchmark.png)

## Experiment

The six evaluation cones contain 14,224 of 21,815 eligible stars after a deterministic 3,000-source cap per field. Each cone has a 2° radius. Cuts require G ≤18.5, parallax signal-to-noise ≥10, RUWE <1.4, at least ten visibility periods, usable colour and proper motion, and parallax within 35% of the field centre. The four original viewer fields provide another 5,257 distinct sources. The protocol and six field names were committed [before evaluation](https://github.com/MarinJursic/star-cluster-explorer/commit/5b2745cc5b9c94c876ed4f2394332bd9d1485306).

Four procedures use the same stars. Spatial DBSCAN uses three Cartesian coordinates. Motion DBSCAN adds two proper-motion coordinates. The two probabilistic models fit a mixture of three Gaussians to parallax and proper motion, initialized from the motion DBSCAN group. Full covariance integrates over each star's latent astrometry using extreme-deconvolution EM. Zero error turns off that measurement model. Neither mixture reads the published memberships during fitting. Each uses the same fixed threshold of 0.5. [Equations, assumptions and algorithm](../research/methods.md)

## Held-out results

Each field contributes equally to these means. Lower is better for Brier score and log loss. Higher is better for F1 and average precision (AP).

| Membership reference | Method | F1 | AP | Brier | Log loss |
|---|---|---:|---:|---:|---:|
| Alfonso | Spatial DBSCAN | 0.5961 | — | — | — |
| Alfonso | Motion DBSCAN | 0.8666 | — | — | — |
| Alfonso | Zero-error mixture | 0.9716 | 0.9867 | 0.00861 | 0.0482 |
| Alfonso | Full-covariance mixture | 0.9671 | 0.9890 | 0.00992 | 0.0582 |
| Hunt & Reffert | Spatial DBSCAN | 0.6568 | — | — | — |
| Hunt & Reffert | Motion DBSCAN | 0.8993 | — | — | — |
| Hunt & Reffert | Zero-error mixture | 0.8882 | 0.9664 | 0.03522 | 0.1914 |
| Hunt & Reffert | Full-covariance mixture | 0.8906 | 0.9704 | 0.03532 | 0.1956 |

The primary mean paired ΔF1 was **−0.00448**, with a field-bootstrap 95% interval of **[−0.00745, −0.00131]** and a two-sided sign-flip p-value of **0.125**. Against Hunt & Reffert it was **+0.00232**, interval **[−0.00161, +0.00865]**, p = **0.8125**. The first interval describes resampling these six observed fields. The sign-flip test asks a different question under sign exchangeability. With six deliberately selected fields, both are coarse summaries.

Motion DBSCAN beat both mixtures on mean F1 against the second reference. The full-covariance model improved mean AP against both catalogues while its Brier and log-loss scores worsened slightly. Ranking, thresholded decisions and probability quality answer different questions.

### Full covariance against Alfonso et al.

| Cluster | Stars | F1 | Recovered | Unlisted estimates | Missed |
|---|---:|---:|---:|---:|---:|
| IC 2391 | 942 | 0.9825 | 225 | 6 | 2 |
| Melotte 20 | 1,282 | 0.9803 | 424 | 16 | 1 |
| NGC 2516 | 3,000 | 0.9800 | 759 | 18 | 13 |
| NGC 6475 | 3,000 | 0.9553 | 769 | 66 | 6 |
| NGC 7092 | 3,000 | 0.9510 | 136 | 3 | 11 |
| NGC 752 | 3,000 | 0.9533 | 153 | 6 | 9 |

The secondary reference requires published probability ≥0.5. For NGC 7092 the Hunt & Reffert parent table identifies the cluster as Theia 517 in its list of crossmatches. The acquisition script verifies this alias. All twenty probabilistic fits converged within the frozen iteration limit. [All 48 evaluation comparisons](../research/release-metrics.csv) · [Calibration bins](../data/benchmark/scores.json) · [Fit traces and parameters](../data/benchmark/diagnostics.json)

## A disagreement worth inspecting

In NGC 752, Gaia DR3 **342896414954288512** has a parallax of **2.444 ± 0.026 mas**. Its zero-error membership probability is **0.958**, compared with **0.022** under full covariance. Alfonso lists it and Hunt & Reffert omit it at the chosen threshold. Another source in the same cone, **342929430367116544**, has a less precise parallax of **1.985 ± 0.173 mas**. Its probability rises from **0.105 to 0.978**. Both references omit it. These cases illustrate how fitting a different intrinsic dispersion and marginalizing observation error can move individual estimates in opposite directions.

## How to reuse this case study

**Product description.** Star Cluster Explorer is an offline Gaia DR3 atlas for comparing open-cluster membership models. Orbit a measured star field, inspect a source in two linked plots and compare the estimates with published catalogues.

**Research summary.** We implemented a probabilistic model of stellar membership, verified its Gaussian-conditioning equations and tested whether star-specific covariance improves catalogue agreement. A matched ablation on six previously unused fields found slightly lower mean F1 against one reference and slightly higher mean F1 against another. Both references draw on Gaia, and neither supplies independent physical truth.

The application is a self-initiated research demonstration. The original software, third-party measurements, reference flags and fonts have distinct reuse terms. [Attribution and reuse](../README.md#attribution-and-reuse)
