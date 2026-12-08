"""Fetch four small public cones and derive the offline input cache (Python 3.9+)."""
import csv
import hashlib
import io
import json
import math
import subprocess
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
FIELDS = json.loads((ROOT / "analysis/fields.json").read_text())
ESA = "https://gea.esac.esa.int/tap-server/tap/sync"
CDS = "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv"
COLUMNS = ["source_id", "east_pc", "north_pc", "depth_pc", "pmra", "pmdec",
           "g_mag", "bp_rp", "distance_error_pc", "reference"]
LIMIT = 20000


def query(field):
    return f"""SELECT source_id,ra,dec,parallax,parallax_error,pmra,pmdec,
      phot_g_mean_mag,bp_rp FROM gaiadr3.gaia_source
    WHERE 1=CONTAINS(POINT('ICRS',ra,dec),CIRCLE('ICRS',{field['ra']},{field['dec']},2))
      AND parallax BETWEEN {field['plx'] * 0.65:.6f} AND {field['plx'] * 1.35:.6f}
      AND parallax_over_error >= 10 AND ruwe < 1.4 AND visibility_periods_used >= 10
      AND phot_g_mean_mag <= 18.5 AND pmra IS NOT NULL AND pmdec IS NOT NULL
      AND bp_rp IS NOT NULL"""


def fetch(base, parameters):
    url = base + "?" + urlencode(parameters)
    # System curl uses the platform CA store. No credentials or raw files.
    return subprocess.check_output(["curl", "--compressed", "--fail", "--silent", "--show-error",
                                    "--location", "--max-time", "90", "--retry", "2", url],
                                   text=True)


def reference_rows(field):
    data = fetch(CDS, {"-source": "J/A+A/689/A18/members",
                       "-out": "Cluster,GaiaDR3,RA_ICRS,DE_ICRS,pmRA,pmDE,Plx",
                       "Cluster": field["catalogue"], "-out.max": LIMIT})
    pairs = [line.strip().split() for line in data.splitlines() if not line.startswith("#")]
    rows = [r[1:] for r in pairs if len(r) == 7 and r[0] == field["catalogue"] and r[1].isdigit()]
    if not 0 < len(rows) < LIMIT:
        raise ValueError(f"Empty or truncated membership list for {field['name']}")
    return rows


def match_reference(source, reference):
    # Some published integers have the binary64 representation of the DR3 ID.
    # This is only a candidate index. Verify *every* association independently.
    candidates = {}
    for row in source:
        exact = int(row["source_id"])
        for key in {exact, int(float(exact))}:
            candidates.setdefault(key, []).append(row)
    members, repaired = set(), []
    for pub_id, ra, dec, pmra, pmdec, plx in reference:
        hits = []
        for row in candidates.get(int(pub_id), []):
            dra = (float(row["ra"])-float(ra)+180) % 360-180
            ddec = float(row["dec"])-float(dec)
            sep = 3600*math.hypot(dra*math.cos(math.radians(float(dec))), ddec)
            dpm = max(abs(float(row["pmra"])-float(pmra)), abs(float(row["pmdec"])-float(pmdec)))
            dplx = abs(float(row["parallax"])-float(plx))
            if sep < 0.01 and dpm < 0.001 and dplx < 0.001:
                hits.append((row["source_id"], sep, dpm, dplx))
        if not hits:
            continue
        if len(hits) != 1 or hits[0][0] in members:
            raise ValueError("Non-unique published membership association")
        source_id, sep, dpm, dplx = hits[0]
        members.add(source_id)
        if source_id != pub_id:
            repaired.append([source_id, pub_id, round(sep, 9), round(dpm, 9), round(dplx, 9)])
    return members, sorted(repaired, key=lambda row: int(row[0]))


def derive(row, field, members):
    ra, dec = map(math.radians, [float(row["ra"])-field["ra"], float(row["dec"])])
    dec0 = math.radians(field["dec"])
    plx = float(row["parallax"])
    d = 1000 / plx
    # Rotate the heliocentric vector onto the east, north, sight-line basis.
    east = math.cos(dec) * math.sin(ra)
    north = math.sin(dec)*math.cos(dec0) - math.cos(dec)*math.sin(dec0)*math.cos(ra)
    radial = math.sin(dec)*math.sin(dec0) + math.cos(dec)*math.cos(dec0)*math.cos(ra)
    values = [d*east, d*north, d*radial-1000/field["plx"], float(row["pmra"]),
              float(row["pmdec"]), float(row["phot_g_mean_mag"]), float(row["bp_rp"]),
              1000*float(row["parallax_error"])/plx**2]
    return [row["source_id"], *[round(v, 5) for v in values], int(row["source_id"] in members)]


def acquire():
    fields = []
    audit = {}
    for field in FIELDS:
        params = dict(REQUEST="doQuery", LANG="ADQL", FORMAT="csv", MAXREC=LIMIT, QUERY=query(field))
        source = list(csv.DictReader(io.StringIO(fetch(ESA, params))))
        if not 0 < len(source) < LIMIT:
            raise ValueError("Empty or truncated cone")
        reference = reference_rows(field)
        members, repaired = match_reference(source, reference)
        rows = sorted((derive(s, field, members) for s in source), key=lambda r: int(r[0]))
        if len(set(r[0] for r in rows)) != len(rows) or not any(r[-1] for r in rows):
            raise ValueError("Invalid source ID join")
        fields.append({**field, "stars": rows})
        audit[field["key"]] = dict(query=query(field), qualifying=len(rows), referenceList=len(reference),
                                  exact=len(members)-len(repaired), repaired=repaired,
                                  joined=sum(r[-1] for r in rows), sourceIdSHA256=hashlib.sha256(
                                      "\n".join(r[0] for r in rows).encode()).hexdigest())
        print(field["name"], len(rows), "sources,", audit[field["key"]]["joined"], "reference", flush=True)
    (ROOT / "data/sample.json").write_text(json.dumps(dict(columns=COLUMNS,fields=fields), separators=(",",":"))+"\n")
    (ROOT / "data/acquisition.json").write_text(json.dumps(audit, indent=2)+"\n")


if __name__ == "__main__":
    acquire()
