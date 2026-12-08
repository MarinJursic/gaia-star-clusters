"""Build the portable two-page research brief from the release scores and figure."""

import json
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph, Table, TableStyle

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs"
INK = "#172739"
BLUE = "#146396"
MUTED = "#4d5963"
WIDTH, HEIGHT = A4
LEFT = 42
SPAN = WIDTH - 2 * LEFT


def paragraph(c, text, top, size=11, colour=INK, face="Helvetica", leading=16):
    item = Paragraph(
        text,
        ParagraphStyle(
            "body",
            fontName=face,
            fontSize=size,
            leading=leading,
            textColor=colors.HexColor(colour),
        ),
    )
    _, h = item.wrap(SPAN, HEIGHT)
    item.drawOn(c, LEFT, HEIGHT - top - h)
    return top + h


def header(c, page):
    c.setFillColor(colors.HexColor(BLUE))
    c.setFont("Helvetica-Bold", 9)
    c.drawString(LEFT, HEIGHT - 38, "STAR CLUSTER EXPLORER   /   RESEARCH BRIEF")
    c.setFont("Helvetica", 9)
    c.drawRightString(WIDTH - LEFT, HEIGHT - 38, "Gaia DR3   /   v2.0.0")
    c.setStrokeColor(colors.HexColor("#bcc6ce"))
    c.line(LEFT, HEIGHT - 49, WIDTH - LEFT, HEIGHT - 49)
    c.line(LEFT, 42, WIDTH - LEFT, 42)
    c.setFillColor(colors.HexColor(MUTED))
    c.drawString(LEFT, 27, "Marin Jursic    /    8 December 2026")
    c.drawRightString(WIDTH - LEFT, 27, f"{page} / 2")


def table(c, top, rows, widths):
    t = Table(rows, colWidths=widths)
    t.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor(INK)),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                (
                    "ROWBACKGROUNDS",
                    (0, 1),
                    (-1, -1),
                    [colors.white, colors.HexColor("#f1f5f7")],
                ),
                ("LINEBELOW", (0, 0), (-1, 0), 0.7, colors.HexColor(BLUE)),
            ]
        )
    )
    _, height = t.wrap(SPAN, HEIGHT)
    t.drawOn(c, LEFT, HEIGHT - top - height)
    return top + height


def main():
    report = json.loads((ROOT / "data/benchmark/scores.json").read_text())
    fields = [f for f in report["fields"].values() if f["split"] == "evaluation"]
    c = Canvas(str(OUT / "Research-brief.pdf"), pagesize=A4, invariant=1)
    c.setTitle("Star Cluster Explorer | Uncertainty and open-cluster membership")
    c.setAuthor("Marin Jursic")
    header(c, 1)
    y = paragraph(
        c,
        "Does knowing a star's measurement error improve membership estimates?",
        72,
        28,
        INK,
        "Times-Roman",
        32,
    )
    y = paragraph(
        c, "A paired ablation across six Gaia DR3 cluster fields", y + 11, 14, BLUE
    )
    y = paragraph(
        c,
        "We fitted two Gaussian mixtures to the same 14,224 stars. Giving the model each star's full measurement covariance slightly reduced mean F1 against one published catalogue and slightly increased it against another.",
        y + 18,
    )
    rows = [
        [
            "Membership reference",
            "Zero-error F1",
            "Full-error F1",
            "Difference",
            "Sign-flip p",
        ]
    ]
    for ref, label in [
        ("alfonso", "Alfonso et al."),
        ("huntReffert", "Hunt & Reffert"),
    ]:
        m = report["macro"][ref]
        s = report["paired"][ref]
        rows.append(
            [
                label,
                f'{m["gaussian"]["f1"]:.4f}',
                f'{m["xd"]["f1"]:.4f}',
                f'{s["mean"]:+.5f}',
                f'{s["signFlipP"]:.4f}',
            ]
        )
    y = table(c, y + 16, rows, [SPAN - 328, 82, 82, 82, 82])
    y = paragraph(
        c,
        "Full covariance improved average precision against both catalogues. Its Brier score and log loss worsened slightly against each. For Alfonso et al., the field-bootstrap 95% interval for the mean F1 difference was [-0.00745, -0.00131]. Six selected fields give limited evidence about other clusters.",
        y + 15,
    )
    figure_h = SPAN * 4.8 / 11
    c.drawImage(
        str(OUT / "Benchmark.png"),
        LEFT,
        HEIGHT - y - figure_h - 19,
        width=SPAN,
        height=figure_h,
    )
    y += figure_h + 32
    paragraph(
        c,
        "The left panel compares thresholded agreement. The right pools the six fields in ten probability bins. Points on the diagonal would have a mean prediction equal to the observed catalogue fraction.",
        y,
        10,
        MUTED,
    )
    c.showPage()
    header(c, 2)
    y = paragraph(c, "How the comparison works", 72, 26, INK, "Times-Roman", 30)
    y = paragraph(
        c,
        "The field list, primary endpoint, membership threshold and comparison models were recorded before evaluation. Each model sees only the field's observed features during fitting. The four original viewer fields are separate from these six.",
        y + 12,
    )
    y = paragraph(c, "The probabilistic model", y + 15, 14, BLUE, "Helvetica-Bold")
    y = paragraph(
        c,
        "The latent vector contains parallax and two proper-motion components. The likelihood of each observed star uses the sum of its measured covariance and the component's intrinsic covariance. EM estimates intrinsic means, dispersions and mixture weights. Both models start from the same largest motion-DBSCAN group and use a 0.5 membership threshold. The zero-error control sets all measurement covariances to zero.",
        y + 5,
    )
    y = paragraph(
        c, "Recovered and unlisted estimates", y + 16, 14, BLUE, "Helvetica-Bold"
    )
    rows = [["Cluster", "Stars", "Recovered", "Unlisted", "Missed", "Full-error F1"]]
    for f in fields:
        m = f["scores"]["alfonso"]["xd"]
        rows.append(
            [
                f["name"],
                f'{f["n"]:,}',
                m["recovered"],
                m["extra"],
                m["missed"],
                f'{m["f1"]:.4f}',
            ]
        )
    y = table(c, y + 7, rows, [SPAN - 347, 58, 77, 64, 61, 87])
    y = paragraph(
        c, "A source the catalogues disagree on", y + 15, 14, BLUE, "Helvetica-Bold"
    )
    y = paragraph(
        c,
        "In NGC 752, Gaia DR3 342896414954288512 has parallax 2.444 ± 0.026 mas. Its membership probability falls from 0.958 to 0.022 when measurement error is included. Alfonso lists it. Hunt &amp; Reffert omit it at their 0.5 probability threshold. Both catalogues use Gaia astrometry, so physical membership remains uncertain.",
        y + 5,
    )
    y = paragraph(c, "Reproduction and credits", y + 15, 14, BLUE, "Helvetica-Bold")
    y = paragraph(
        c,
        'The release includes the offline viewer, cached inputs, equations, calibration bins, fit traces, tests and acquisition commands. <link color="#146396" href="https://github.com/MarinJursic/star-cluster-explorer/releases/tag/v2.0.0">Versioned repository release</link>. Data: ESA/Gaia/DPAC, supported by institutions in the Gaia Multilateral Agreement. Educational use under CC BY-NC 3.0 IGO. Memberships: <link color="#146396" href="https://doi.org/10.26093/cds/vizier.36890018">Alfonso et al. (2024)</link> and <link color="#146396" href="https://doi.org/10.26093/cds/vizier.36860042">Hunt &amp; Reffert (2024)</link> via CDS/VizieR. Model: <link color="#146396" href="https://arxiv.org/abs/0905.2979">Bovy, Hogg &amp; Roweis</link>.',
        y + 5,
        9.5,
        MUTED,
        leading=14,
    )
    if y > HEIGHT - 58:
        raise ValueError("Text extends into footer")
    c.showPage()
    c.save()


if __name__ == "__main__":
    main()
