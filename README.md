# Gaia star clusters

**Which stars belong to the same cluster?** Stars can look like neighbours from Earth even when they are far apart or moving in different directions. We used measurements from ESA’s Gaia space telescope to pick likely members twice. First we grouped stars by where they are in space. Then we also considered how fast and in which direction they move across the sky.

**Watch one star change groups** · 28 seconds, with narration

https://github.com/user-attachments/assets/25be5416-5617-4bca-9da8-4ae313a24c30

The star in the video sits near the center of the Pleiades. The first model includes it. But the star drifts west while the listed cluster members drift east. When we include motion, the model leaves it out. Across this field, it also recovers **35 more stars** on the published list.

**Why check membership?** To estimate a cluster’s age, astronomers compare the colours and brightnesses of its stars. First they need to decide which stars to count. In this viewer, pick a star, switch models, then open **Measurements** to see whether the published list agrees. A disagreement gives you a specific star to investigate. [How the catalogue authors used their member lists](https://doi.org/10.1051/0004-6361/202450901)

[Open the offline viewer](https://github.com/MarinJursic/gaia-star-clusters/releases/download/v2.1.1/Star-Cluster-Explorer.html) · [Download the walkthrough](https://github.com/MarinJursic/gaia-star-clusters/releases/download/v2.1.1/Membership-walkthrough.mp4) · [Silent star-field film](https://github.com/MarinJursic/gaia-star-clusters/releases/download/v2.1.1/Cluster-motion.mp4)

## What the results show

**Motion helped separate cluster members from nearby stars.** In the Pleiades, the position-only model recovered 723 of the 770 stars listed by Alfonso and colleagues. Adding motion recovered 758 and cut the number of unlisted estimates from 121 to 59.

| Held-out cluster | Listed members in the sample | Recovered using position | Recovered using position + motion | Unlisted estimates, before → after |
|---|---:|---:|---:|---:|
| Pleiades | 770 | 723 | 758 | 121 → 59 |
| IC 2602 | 263 | 230 | 256 | 80 → 12 |

The viewer includes 5,257 stars across four fields. Praesepe and Blanco 1 were used to choose the model settings. On the two held-out clusters, mean F1 rose from **0.849 to 0.960**. F1 balances how many listed stars a model recovers with how many of its predictions appear in the catalogue. The two models were tuned separately. Keeping the original spatial scale and adding motion gave **0.894**. [Four-field study](outputs/Field-report.md)

**Accounting for each star’s measurement error gave mixed results.** A second experiment used six previously unused fields with 14,224 stars. The two Gaussian mixtures used the same inputs, starting groups and membership threshold. The only difference was whether they used Gaia’s reported measurement errors.

| Model | Mean F1 against Alfonso et al. | Mean F1 against Hunt & Reffert |
|---|---:|---:|
| Position only (DBSCAN) | 0.5961 | 0.6568 |
| Position + motion (DBSCAN) | 0.8666 | **0.8993** |
| Gaussian mixture, ignoring measurement error | **0.9716** | 0.8882 |
| Gaussian mixture, including measurement error | 0.9671 | 0.8906 |

The extra error information slightly improved how the mixture ranked stars against both lists. It lowered F1 against one catalogue and raised it against the other. The primary paired difference was −0.0045 F1 (two-sided sign-flip p = 0.125). Both catalogues use Gaia measurements, and an unlisted star can still be a physical member. [Research brief](outputs/Research-brief.md) · [Equations and assumptions](research/methods.md)

## How it works

```text
Gaia DR3 observations --> Quality cuts --> Stars in each field
                                                  |
                 +----------------+---------------+
                 |                |               |
             Position       Position + motion   Parallax + motion
                 |                |               |
               DBSCAN           DBSCAN       Gaussian mixture
                 |                |          with / without errors
                 +----------------+---------------+
                                  |
                           Predicted members
                                  |
Published member lists ------> Compare ------> Offline viewer
```

The sky uses inverse-parallax distances in parsecs. Proper motion is measured in milliarcseconds per year. Optional vectors show the tangential displacement implied by 20,000 years of the measured motion. Switching views connects two measurements of the same star. The transition does not represent elapsed time.

## Run locally

Download the HTML above and open it in a browser. Or run the checkout with Node 22 or later:

```sh
npm start
```

Open [localhost:4178](http://127.0.0.1:4178). Arrow keys orbit the 3D view, + and − zoom, Home resets and Enter inspects a visible star. Reduced-motion mode switches projections immediately.

<details>
<summary>Reproduce the analysis, tests and film</summary>

Python 3.9–3.12 can run the analysis from the included data. No archive credentials are needed.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/experiment.py
python analysis/benchmark.py
python analysis/verify_release.py
npm run build
npm ci
npm test
python -m unittest discover -s tests -p 'test_*.py'
npm run test:browser
```

To refresh the Gaia and VizieR data, run `python analysis/acquire.py` and `python analysis/acquire_benchmark.py` before the analysis commands. The [frozen protocol](research/protocol.md) specifies the six evaluation fields and the [acquisition manifest](data/benchmark/manifest.json) records the queries and sample sizes.

Browser tests use installed Chrome or the Chromium executable in `CHROME_PATH`. Record the viewer with `npm run record` using FFmpeg with H.264 and animated WebP support on the path (or set `FFMPEG_PATH`). That film contains only the sky canvas. Use `npm run record:walkthrough` to capture the narrated Pleiades example from the public controls. The walkthrough uses the checked-in audio and optional English subtitle track. Regenerate the screenshots with `npm run test:browser -- --capture`.

</details>

## Sources and attribution

- **Star positions, brightness and motion** come from ESA’s Gaia mission, processed by the Gaia Data Processing and Analysis Consortium (DPAC). Funding for DPAC has been provided by national institutions participating in the Gaia Multilateral Agreement. The derived data, viewer imagery and recording use the archive’s CC BY-NC 3.0 IGO terms. [Gaia Archive](https://gea.esac.esa.int/archive/) · [DR3 release paper](https://doi.org/10.1051/0004-6361/202243940) · [Data terms](https://www.cosmos.esa.int/web/gaia-users/license)
- **Published memberships** come from Alfonso, García-Varela & Vieira (2024) and Hunt & Reffert (2024), via CDS/VizieR. The cache keeps derived membership flags and exact Gaia DR3 source IDs. [Alfonso paper](https://doi.org/10.1051/0004-6361/202450901) · [Alfonso catalogue](https://doi.org/10.26093/cds/vizier.36890018) · [Hunt & Reffert catalogue](https://doi.org/10.26093/cds/vizier.36860042) · [CDS terms](https://cds.unistra.fr/legals/)
- **The measurement-error model** follows the extreme-deconvolution method of Bovy, Hogg & Roweis. [Method paper](https://arxiv.org/abs/0905.2979)
- **Walkthrough narration** was generated with Piper’s English LJ Speech voice, trained on public-domain recordings. The script and timing are in the [subtitle file](assets/walkthrough.vtt). [Voice model card](https://huggingface.co/rhasspy/piper-voices/blob/v1.0.0/en/en_US/ljspeech/medium/MODEL_CARD) · [LJ Speech dataset](https://keithito.com/LJ-Speech-Dataset/)
- **Design** draws on Cortex’s single subject and edge controls, the sequencing of Atlas by Vaonis and the point symbols in Josh Lewis’s Star Charts. The sky and film are drawn from the measured stars. [Cortex](https://cortex-next.vercel.app/) · [Atlas by Vaonis](https://www.awwwards.com/sites/atlas-by-vaonis) · [Star Charts](https://dribbble.com/shots/3739800-Star-Charts)

Bundled fonts carry the SIL Open Font License. Original project code has no separate open-source licence. [Font notices](assets/fonts)
