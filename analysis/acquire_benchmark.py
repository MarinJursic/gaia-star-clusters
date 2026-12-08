"""Rebuild ten compact covariance samples from public DR3 cone queries."""

import csv
import gzip
import hashlib
import io
import json
import math
import argparse
from concurrent.futures import ThreadPoolExecutor
from acquire import (
    ROOT,
    ESA,
    CDS,
    FIELDS,
    LIMIT,
    fetch,
    query,
    reference_rows,
    match_reference,
    derive,
)

OUT = ROOT / "data/benchmark"
NEW = json.loads((ROOT / "analysis/evaluation_fields.json").read_text())
NAMES = [
    "source_id",
    "east_pc",
    "north_pc",
    "depth_pc",
    "pmra",
    "pmdec",
    "parallax",
    "var_plx",
    "cov_plx_pmra",
    "cov_plx_pmdec",
    "var_pmra",
    "cov_pmra_pmdec",
    "var_pmdec",
    "alfonso",
    "hunt_reffert",
]


def secondary_reference(field, stars):
    name = field["catalogue"]
    if name == "NGC_7092":
        # The published parent-row alias table explicitly identifies Theia_517.
        aliases = fetch(
            CDS,
            {
                "-source": "J/A+A/686/A42/clusters",
                "Name": "Theia_517",
                "-out": "Name,AllNames",
                "-out.max": 5,
            },
        )
        if not any(
            r.startswith("Theia_517") and name in r.split()[-1].split(",")
            for r in aliases.splitlines()
        ):
            raise ValueError("Published NGC 7092 alias is unavailable")
        name = "Theia_517"
    raw = fetch(
        CDS,
        {
            "-source": "J/A+A/686/A42/members",
            "Name": name,
            "Prob": ">=0.5",
            "-out": "Name,GaiaDR3,Prob,RA_ICRS,DE_ICRS",
            "-out.max": LIMIT,
        },
    )
    rows = [line.split() for line in raw.splitlines() if line.startswith(name + " ")]
    if not rows:
        raise ValueError("Check Hunt & Reffert designation for " + field["name"])
    if len(rows) >= LIMIT:
        raise ValueError("Secondary list truncated")
    by_id = {r[1]: r for r in rows}
    matched = set()
    for star in stars:
        row = by_id.get(star["source_id"])
        if row:
            dra = (float(star["ra"]) - float(row[3]) + 180) % 360 - 180
            ddec = float(star["dec"]) - float(row[4])
            sep = 3600 * math.hypot(dra * math.cos(math.radians(float(row[4]))), ddec)
            if float(row[2]) < 0.5 or sep >= 0.1:
                raise ValueError("Secondary association failed")
            matched.add(row[1])
    return matched, len(rows), name


def join_primary(stars, references):
    """Treat repeated membership assertions as a set; reject ambiguous primaries."""
    candidates = {}
    for star in stars:
        exact = int(star["source_id"])
        for key in {exact, int(float(exact))}:
            candidates.setdefault(key, []).append(star)
    members, repairs = set(), set()
    repeated = 0
    for row in references:
        hits, repaired = match_reference(candidates.get(int(row[0]), []), [row])
        repeated += len(hits & members)
        members.update(hits)
        repairs.update(r[0] for r in repaired)
    return members, repairs, repeated


def covariance(s):
    a, b, c = (float(s[k + "_error"]) for k in ("parallax", "pmra", "pmdec"))
    p, q, r = (
        float(s[k + "_corr"]) for k in ("parallax_pmra", "parallax_pmdec", "pmra_pmdec")
    )
    if (
        min(a, b, c) <= 0
        or max(abs(p), abs(q), abs(r)) >= 1
        or 1 + 2 * p * q * r - p * p - q * q - r * r <= 0
    ):
        raise ValueError("Invalid reported covariance")
    return [
        float(f"{v:.10g}")
        for v in (a * a, p * a * b, q * a * c, b * b, r * b * c, c * c)
    ]


def acquire_field(field):
    adql = query(field).replace(
        "phot_g_mean_mag,bp_rp FROM",
        "phot_g_mean_mag,bp_rp,pmra_error,"
        "pmdec_error,parallax_pmra_corr,parallax_pmdec_corr,pmra_pmdec_corr FROM",
    )
    raw = fetch(
        ESA,
        dict(REQUEST="doQuery", LANG="ADQL", FORMAT="csv", MAXREC=100000, QUERY=adql),
    )
    stars = list(csv.DictReader(io.StringIO(raw)))
    if not 0 < len(stars) < 100000 or len(set(s["source_id"] for s in stars)) != len(
        stars
    ):
        raise ValueError("Empty, duplicate or truncated cone")
    eligible = len(stars)
    stars.sort(key=lambda s: hashlib.sha256(s["source_id"].encode()).digest())
    stars = sorted(stars[:3000], key=lambda s: int(s["source_id"]))
    ref = reference_rows(field)
    # Identical published rows express the same membership. Keep the v1
    # one-to-one astrometric check for all distinct records and candidate IDs.
    distinct_reference = sorted(set(map(tuple, ref)))
    members, repairs, repeated = join_primary(stars, distinct_reference)
    hr, nhr, hr_name = secondary_reference(field, stars)
    rows = [
        derive(s, field, members)[:6]
        + [
            float(s["parallax"]),
            *covariance(s),
            int(s["source_id"] in members),
            int(s["source_id"] in hr),
        ]
        for s in stars
    ]
    data = (json.dumps(rows, separators=(",", ":")) + "\n").encode()
    file = OUT / (field["key"] + ".json.gz")
    with file.open("wb") as target, gzip.GzipFile(
        filename="", mode="wb", fileobj=target, mtime=0
    ) as g:
        g.write(data)
    print(field["name"], eligible, "eligible,", len(rows), "archived", flush=True)
    record = dict(
        key=field["key"],
        name=field["name"],
        catalogue=field["catalogue"],
        plx=field["plx"],
        split="evaluation" if field in NEW else "context",
        query=adql,
        eligible=eligible,
        sampled=len(rows),
        alfonsoList=len(ref),
        duplicateReferenceRows=len(ref) - len(distinct_reference),
        alfonsoJoined=len(members),
        repeatedVerifiedAssociations=repeated,
        roundedIdsVerified=len(repairs),
        huntReffertName=hr_name,
        huntReffertList=nhr,
        huntReffertJoined=len(hr),
        contentSHA256=hashlib.sha256(data).hexdigest(),
    )
    checkpoint = ROOT / "work/acquisition-checkpoints"
    checkpoint.mkdir(parents=True, exist_ok=True)
    (checkpoint / (field["key"] + ".json")).write_text(json.dumps(record))
    return record


def resume_field(field):
    path = ROOT / "work/acquisition-checkpoints" / (field["key"] + ".json")
    cache = OUT / (field["key"] + ".json.gz")
    if path.exists() and cache.exists():
        record = json.loads(path.read_text())
        if (
            hashlib.sha256(gzip.decompress(cache.read_bytes())).hexdigest()
            == record["contentSHA256"]
        ):
            record.setdefault("repeatedVerifiedAssociations", 0)
            record.setdefault("huntReffertName", field["catalogue"])
            return record
    return acquire_field(field)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--resume",
        action="store_true",
        help="reuse verified checkpoints from this acquisition",
    )
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        manifest = list(
            pool.map(resume_field if args.resume else acquire_field, FIELDS + NEW)
        )
    (OUT / "manifest.json").write_text(
        json.dumps(dict(columns=NAMES, fields=manifest), indent=2) + "\n"
    )
