import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const file = (name) =>
  readFileSync(new URL("../data/" + name, import.meta.url));
const sample = file("sample.json"),
  { fields, columns } = JSON.parse(sample);
const results = JSON.parse(file("results.json")),
  acquisition = JSON.parse(file("acquisition.json"));
test("frozen release, cache hash and independent fields", () => {
  assert.equal(
    createHash("sha256").update(sample).digest("hex"),
    results.sampleSHA256,
  );
  assert.deepEqual(
    fields.filter((f) => f.split === "held-out").map((f) => f.key),
    ["pleiades", "ic2602"],
  );
  const all = fields.flatMap((f) => f.stars.map((r) => r[0]));
  assert.equal(new Set(all).size, 5257);
  assert.equal(all.length, 5257);
});
for (const f of fields) {
  test(f.name + " source identity, join repairs, units and selection", () => {
    const a = acquisition[f.key],
      ids = new Set(f.stars.filter((r) => r[9]).map((r) => r[0]));
    assert.equal(f.stars.length, a.qualifying);
    assert.equal(
      createHash("sha256")
        .update(f.stars.map((r) => r[0]).join("\n"))
        .digest("hex"),
      a.sourceIdSHA256,
    );
    assert.equal(ids.size, a.joined);
    assert.equal(ids.size, a.exact + a.repaired.length);
    assert.equal(new Set(a.repaired.map((r) => r[0])).size, a.repaired.length);
    for (const [id, published, sep, dpm, dplx] of a.repaired) {
      assert.ok(ids.has(id));
      assert.notEqual(id, published);
      assert.equal(BigInt(Number(id)), BigInt(published));
      assert.ok(sep < 0.01 && dpm < 0.001 && dplx < 0.001);
    }
    for (const r of f.stars) {
      assert.equal(r.length, columns.length);
      assert.match(r[0], /^\d{16,19}$/);
      assert.ok(r.slice(1).every(Number.isFinite));
      const d = Math.hypot(r[1], r[2], 1000 / f.plx + r[3]);
      assert.ok(r[8] / d <= 0.100001);
      assert.ok(r[6] <= 18.5);
      assert.ok(
        (Math.atan2(Math.hypot(r[1], r[2]), 1000 / f.plx + r[3]) * 180) /
          Math.PI <=
          2.00001,
      );
    }
  });
  for (const mode of ["position", "motion"])
    test(f.name + " " + mode + " scores agree with per-star flags", () => {
      const { indices, metrics: m } = results.fields[f.key][mode],
        pred = new Set(indices);
      const tp = indices.filter((i) => f.stars[i][9]).length,
        ref = f.stars.filter((r) => r[9]).length;
      assert.ok(
        indices.every(
          (i) => Number.isInteger(i) && i >= 0 && i < f.stars.length,
        ),
      );
      assert.equal(pred.size, indices.length);
      assert.equal(m.recovered, tp);
      assert.equal(m.missed, ref - tp);
      assert.equal(m.extra, pred.size - tp);
      assert.equal(m.precision, tp / pred.size);
      assert.equal(m.recall, tp / ref);
      assert.equal(m.f1, (2 * tp) / (ref + pred.size));
      assert.equal(m.jaccard, tp / (pred.size + ref - tp));
    });
}
test("example is an unlisted spatial estimate that motion excludes", () => {
  const f = fields[0],
    i = f.stars.findIndex((r) => r[0] === "65242412949567488");
  assert.equal(f.stars[i][9], 0);
  assert.ok(results.fields.pleiades.position.indices.includes(i));
  assert.ok(!results.fields.pleiades.motion.indices.includes(i));
});
