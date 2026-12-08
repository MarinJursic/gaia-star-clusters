# Star Cluster Explorer

Orbit four nearby Gaia DR3 star fields and inspect how a star's position, proper motion and measurement errors affect estimated cluster membership. The offline viewer links each selected star to its catalogue identity, photometry, motion and model result.

[Download the v2.0.0 viewer](https://github.com/MarinJursic/star-cluster-explorer/releases/download/v2.0.0/Star-Cluster-Explorer.html) · [Download the two-page brief](outputs/Research-brief.pdf) · [Read the full results](outputs/Research-brief.md) · [Inspect the equations](research/methods.md) · [Reproduce the results](#reproduce-the-analysis)

**Research finding.** Across six new fields (14,224 stars), adding measurement covariance changed mean F1 from **0.9716 to 0.9671** against Alfonso et al. and from **0.8882 to 0.8906** against Hunt & Reffert. The zero-error control shares the same features, initialization and threshold. Both references use Gaia. [Frozen protocol](research/protocol.md) · [All 48 comparisons](research/release-metrics.csv)

![Pleiades in the Gaia DR3 viewer](outputs/01-Pleiades.png)

## Open the viewer

Download [the standalone HTML](outputs/Star-Cluster-Explorer.html) using GitHub’s **Download raw file** control and open it in a browser. All four fields, model results, scripts and fonts are embedded. The viewer works offline.

To serve a checkout locally, use Node 22 or later. These two commands use built-in Node modules.

```sh
npm run build
npm start
```

Open [the local viewer](http://127.0.0.1:4178). Set `PORT` to choose another port.

- Pick a cluster from the four field thumbnails. Switch **Grouping model** to compare the same stars.
- **Probabilistic** shows the full-covariance mixture and the selected star’s membership probability. **Research benchmark** in the footer compares six other fields with either published membership list.
- Drag to rotate. Scroll or use the + and − controls to zoom. The parsec ruler follows the camera. The orbit icon toggles the east–depth plane guides. Zoom leaves stellar glyph sizes fixed.
- Select a star in either plot. **Catalogued members** toggles published membership rings over the current estimated group. **Inspect a disagreement** cycles through disagreements with that reference.
- **Experiment → Locate this star** opens a measured Pleiades counterexample. Toggle motion and watch the same source leave the estimated group.
- Tab reaches all controls. On the sky, arrows rotate, + and − zoom, Home resets and Enter inspects successive sources. On the diagnostic plot, arrows step through sources. Escape clears a selection on either canvas or closes a dialog. There is no automatic orbit.

## Original four-field comparison

Separately tuned DBSCAN models achieved mean F1 of **0.849 with position** and **0.960 with position and motion** on the held-out Pleiades and IC 2602 fields. At the same spatial scale, adding motion yielded **0.894**. The comparison measures agreement with an existing astrometric membership study within four filtered cones. Each field’s recovered, extra and missed counts, the source-ID audit, scope and uncertainty are in the [research summary](outputs/Field-report.md).

## Reproduce the analysis

The release includes the derived cone cache, score tables, per-source model assignments, full tuning grid and reference-join audit. Python 3.9–3.12 with the pinned packages is supported by the analysis dependencies. The release was run on Python 3.9.6. A network connection is required to install dependencies or repeat archive acquisition.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/experiment.py
python analysis/benchmark.py
python analysis/verify_release.py
npm run build
```

To reacquire both the original four viewer fields and the ten covariance samples from the public archives, run the following from the repository root. The acquisition uses HTTPS and system curl. It requests a small set of columns and discards the raw responses after deriving the cache. To compare with the frozen release, run it in a clean checkout and inspect the resulting diff.

```sh
python analysis/acquire.py
python analysis/acquire_benchmark.py
python analysis/experiment.py
python analysis/benchmark.py
python analysis/verify_release.py
npm run build
git diff --stat -- data outputs/Star-Cluster-Explorer.html
```

The two analysis commands run without network access after dependencies are installed. The verifier reconstructs posteriors in native units independently of the estimator, checks ID uniqueness, and compares all 48 model/reference/field combinations against the frozen CSV. The model stores row-level posterior probabilities for the four interactive fields. For the other six, the input cache and released parameters reconstruct them. Rebuild the figure with `python -m pip install -r analysis/plot-requirements.txt` and `python analysis/plot_benchmark.py`. Generate the two-page PDF with `python analysis/make_brief.py`. Verify downloaded release assets together with `shasum -a 256 -c SHA256SUMS.txt`.

## Verification

```sh
npm ci
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
npm run test:browser
```

Browser tests use local Google Chrome through Playwright Core. Set `CHROME_PATH` to a Chromium executable on systems without the Chrome channel. The browser test builds the HTML, disconnects the test browser from the network and opens the file. It checks all twelve field/model combinations and both benchmark references against the cache, picking, orbit/zoom/reset, keyboard input, linked views, modal focus and responsive widths from 320 to 1440 pixels. Recreate the three product captures with `npm run test:browser -- --capture`.

- [Desktop field](outputs/01-Pleiades.png)
- [Linked proper-motion inspection](outputs/02-Motion-comparison.png)
- [Compact layout](outputs/03-Compact.png)

## Release contents

| Review question | Evidence |
|---|---|
| What was decided before testing? | [Protocol commit](https://github.com/MarinJursic/star-cluster-explorer/commit/5b2745cc5b9c94c876ed4f2394332bd9d1485306) |
| What did the models optimize? | [Mathematical methods](research/methods.md), [EM implementation](analysis/deconvolution.py) |
| Which stars and cuts were used? | [Archive queries, counts, checksums and schemas](data/benchmark/manifest.json) |
| Which conclusions depend on the catalogue? | [Research brief and failure examples](outputs/Research-brief.md), [paired field and calibration figure](outputs/Benchmark.png) |
| How can I reproduce or cite it? | [Verification workflow](.github/workflows/verify.yml), [citation](CITATION.cff), [changelog](CHANGELOG.md) |

## Data and design

- `analysis/fields.json` fixes the four centres, nominal corrected catalogue parallaxes and evaluation split. `analysis/acquire.py` contains both public endpoints, the exact query construction, the join tolerances and the coordinate transform.
- `data/sample.json` is the derived input. Its column list gives row order. Positions and distance error are in pc, proper motions are in mas/yr, G and BP − RP are in magnitudes, and the final flag is the matched published membership. Primary source IDs are strings.
- `data/acquisition.json` records each exact ADQL query, counts, ordered source-ID digest and ID repair evidence. Each repair row contains primary ID, published ID, sky separation in arcseconds, maximum component proper-motion difference in mas/yr and parallax difference in mas.
- `data/results.json` records the SHA-256 of the entire input cache, selected scales, all training trials, held-out macro F1 and all per-field scores. The estimated-group indices point into the corresponding source-ID-sorted field rows. The fit uses the rounded cache directly.
- `src/` contains the accessible UI, Canvas 2D orthographic 3D renderer, diagnostic plot and original styling. The opening camera is oblique to the local Gaia coordinate frame. Every stellar mark and thumbnail comes from this cache. The luminous sky ground and coordinate guides are illustrative rendering layers.
- The large uninterrupted view and user-controlled camera draw on [ETH Zürich Space](https://www.awwwards.com/sites/eth-zurich-space) and [Incredible Space](https://www.awwwards.com/sites/incredible-space). Cool-toned point symbols and fine coordinate lines draw on [Star Charts](https://dribbble.com/shots/3739800-Star-Charts) and the monochrome [Northern Sky print](https://dribbble.com/shots/371290-Starmap-Map-I-The-Northern-Sky-Preview). The compact field selector and adjacent evidence panel adapt the editorial navigation of the [Space Education Dashboard](https://dribbble.com/shots/27419729-Space-Education-Dashboard-UI-Design-for-Solar-System-Explorer). No reference artwork is bundled.

## Attribution and reuse

This work has made use of data from the European Space Agency mission Gaia, processed by the Gaia Data Processing and Analysis Consortium. Funding for DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement. The derived Gaia data, embedded demo data and screenshots use the ESA archive’s **CC BY-NC 3.0 IGO** terms for this non-commercial research demonstration. The processing and rendering are this project’s own. [Gaia credits](https://www.cosmos.esa.int/web/gaia-users/credits) · [Gaia data licence](https://www.cosmos.esa.int/web/gaia-users/license) · [Licence text](https://creativecommons.org/licenses/by-nc/3.0/igo/) · [Gaia mission paper](https://doi.org/10.1051/0004-6361/201629272) · [DR3 release paper](https://doi.org/10.1051/0004-6361/202243940)

Reference membership and centres derive from J. Alfonso, A. García-Varela and K. Vieira (2024), *Exploring Galactic open clusters with Gaia. I. An examination in the first kiloparsec*, A&A 689, A18. The article is CC BY 4.0. Its electronic catalogue, CDS/VizieR J/A+A/689/A18, points to CDS usage terms. The cache carries derived flags and matching evidence for the selected Gaia cones. Cite the authors and CDS/VizieR when reusing them. [Article](https://doi.org/10.1051/0004-6361/202450901) · [Catalogue DOI](https://doi.org/10.26093/cds/vizier.36890018) · [CDS terms](https://cds.unistra.fr/legals/) · [Article licence](https://creativecommons.org/licenses/by/4.0/)

The secondary membership flags derive from E. L. Hunt and S. Reffert (2024), A&A 686, A42, CDS/VizieR J/A+A/686/A42. The cache supplies derived binary labels within sampled cones. Credit both authors, CDS/VizieR and Gaia when using these comparisons. [Catalogue and terms](https://doi.org/10.26093/cds/vizier.36860042)

DM Sans and Instrument Serif (Fontsource packages 5.3.1), and IBM Plex Mono (5.3.2), are bundled as unmodified Latin regular WOFF2 subsets under SIL OFL 1.1. Full notices are in [assets/fonts](assets/fonts) and embedded in the standalone file. The original interface, camera, guides, icons and star rendering are project source. No separate open-source licence has been granted for the original code.
