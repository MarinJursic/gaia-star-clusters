# Star Cluster Explorer

Star Cluster Explorer lets you orbit four nearby open clusters and test whether stars that appear close together also move together. Select a Gaia DR3 source to find it in 3D space, on the colour–magnitude diagram and in proper-motion space. A model switch updates the estimated group while optional rings preserve the published reference membership.

## Results

Adding proper motion increased mean held-out membership F1 from **0.849 to 0.960** across Pleiades and IC 2602. With position scale fixed to the baseline’s 2 pc, the motion model reached **0.894**. The primary comparison allows each model to select its scale on the tuning fields.

| Field | Role | Sources | Reference | Model | Recovered | Extra | Missed | Precision | Recall | F1 |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| Pleiades | Held out | 1,327 | 770 | Position | 723 | 121 | 47 | .857 | .939 | .896 |
| | | | | + motion | 758 | 59 | 12 | .928 | .984 | .955 |
| IC 2602 | Held out | 867 | 263 | Position | 230 | 80 | 33 | .742 | .875 | .803 |
| | | | | + motion | 256 | 12 | 7 | .955 | .973 | .964 |
| Praesepe | Tuning | 1,478 | 667 | Position | 611 | 94 | 56 | .867 | .916 | .891 |
| | | | | + motion | 660 | 20 | 7 | .971 | .990 | .980 |
| Blanco 1 | Tuning | 1,585 | 417 | Position | 313 | 42 | 104 | .882 | .751 | .811 |
| | | | | + motion | 397 | 12 | 20 | .971 | .952 | .961 |

Recovered sources belong to both the estimated group and the field’s matched published list. Extra sources belong only to the estimated group. Missed sources belong only to the published list. The estimated count is recovered plus extra. F1 equals twice the recovered count divided by the sum of estimated and reference counts. Held-out means weight each field equally.

## A source that changes groups

Gaia DR3 **65242412949567488** lies 1.70 pc from the adopted Pleiades centre in 3D. Its proper motion in right ascension is −52.37 mas/yr, whereas the filtered catalogue members have a median of +19.87 mas/yr. Position-only DBSCAN includes it. Adding motion excludes it, in agreement with its absence from the Pleiades reference list. Select **Experiment → Locate this star** in the viewer to reproduce the comparison. “Extra” and “missed” describe disagreement with a published list. Identifying a physical interloper would require independent evidence.

## Sample, version and crossmatch

Data were acquired on **8 December 2026** from ESA’s `gaiadr3.gaia_source` and the Harvard mirror of CDS/VizieR `J/A+A/689/A18/members`. Field centres and nominal parallaxes use the companion `clusters` table. Both source tables refer to Gaia DR3 at J2016.0. DR4 uses a different primary catalogue, consolidation scheme and epoch. This release stays within DR3. [ESA archive](https://gea.esac.esa.int/archive/) · [Published DR3 research](https://doi.org/10.1051/0004-6361/202450901) · [Electronic catalogue](https://doi.org/10.26093/cds/vizier.36890018) · [Official DR4 documentation](https://gea.esac.esa.int/archive/documentation/GDR4/)

Each 2°-radius cone includes all sources with parallax within ±35% of the nominal catalogue parallax, parallax signal-to-noise ≥10, RUWE <1.4, at least ten visibility periods, G ≤18.5 mag and measured proper motions and BP − RP. The maximum query size was 20,000 per field, above every returned count. Selection uses no velocity cut. These quality and brightness cuts favour well-observed stars and can exclude binaries, faint or crowded members. [Astrometric fit quality](https://www.aanda.org/articles/aa/full_html/2021/05/aa40418-21/aa40418-21.html) · [Parallax signal-to-noise and inverse distance](https://academic.oup.com/mnras/article/519/2/1989/6909073)

| Field | Published list, all rows | Filtered exact IDs | Validated rounded IDs | Filtered reference |
|---|---:|---:|---:|---:|
| Pleiades / Melotte 22 | 1,130 | 770 | 0 | 770 |
| Praesepe / NGC 2632 | 862 | 667 | 0 | 667 |
| Blanco 1 | 577 | 113 | 304 | 417 |
| IC 2602 | 457 | 41 | 222 | 263 |

Some published identifiers equal the nearest binary64 representation of a larger Gaia integer. An ID-only join missed 526 reference members across the two affected fields. For every candidate, the pipeline requires an exact primary ID or its binary64-rounded integer, same-epoch separation <0.01 arcsec, both proper-motion component differences <0.001 mas/yr and uncorrected parallax difference <0.001 mas. Associations must be one-to-one. The primary IDs are retained losslessly as strings. The [join audit](../data/acquisition.json) records every repaired pair and its three residuals. The tuning grid and field split stayed fixed through the join correction.

## Method and limitations

Local Cartesian east, north and depth coordinates are a rotation and translation of the heliocentric vector with distance d = 1000 / ϖ pc for ϖ in mas. The field origin uses the published mean corrected parallax. Individual stars use the observed Gaia parallax without a zero-point correction or distance prior. The per-source distance error is the first-order 1000 σϖ / ϖ². Formal fractional uncertainties are ≤10% by construction. Systematic offsets, covariances and unresolved binaries can elongate the inferred depth. Absolute G uses the distance modulus with observed photometry and no extinction correction.

Both models run DBSCAN independently in each targeted field. In the baseline, Cartesian components are divided by a candidate spatial scale. The motion model adds μα* and μδ, multiplied by 4.74047 / nominal parallax and divided by a candidate motion scale. This expresses a common angular scale in km/s equivalents at the nominal field distance. It assumes parallel local tangent axes across each small cone and omits radial velocity, perspective corrections and measurement covariance. The viewer plots measured proper motion in mas/yr.

DBSCAN uses Euclidean distance, ε = 1 and six samples per core neighbourhood. In each field the largest non-noise connected component is the estimated cluster. Ties use component discovery order on sorted primary IDs. Reference flags enter scoring and tuning only. Components in a sparse or crowded field can fragment or merge. This is a targeted recovery test that uses known field centres and nominal distances.

The preselected spatial grid was 0.75, 1, 1.5, 2, 3 and 4 pc. The motion grid was 0.5, 1, 1.5 and 2.5 km/s equivalent. Each model maximized mean F1 on Praesepe and Blanco 1, with ties going to the first, smaller grid values. The chosen baseline uses 2 pc. The motion model uses 4 pc and 2.5 km/s. The latter is the largest tested scale on both axes. Both choices were frozen for Pleiades and IC 2602. The [complete experiment record](../data/results.json) includes the grid, per-source assignments, precision, recall, F1, Jaccard and the fixed-scale sensitivity check.

Two held-out fields give two independent field-level comparisons. Stellar measurements within each cluster are correlated, and the published list used Gaia astrometry and photometry. These scores describe catalogue agreement under this selection. They do not establish completeness for all physical members or performance on an all-sky cluster search.

Acquisition, offline reproduction, software versions, data rights, font licences and credit details are in the [project README](../README.md).
