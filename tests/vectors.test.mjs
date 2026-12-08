import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

// Load the same unbundled scripts that the offline viewer runs in its closure.
const scripts = ["model", "sky"].map((name) =>
  readFileSync(new URL("../src/" + name + ".js", import.meta.url), "utf8"),
);
const displacement = runInNewContext(
  scripts.join("\n") + "\ntangentDisplacement",
  {
    document: { querySelector: () => ({ textContent: "{}" }) },
    matchMedia: () => ({ matches: true }),
  },
);
const radiansPerMas = Math.PI / (180 * 3600000);

test("proper motion at the field centre maps to east and north in parsecs", () => {
  const field = { plx: 10, dec: -52 };
  const [east, north, radial] = displacement(field, ["fixture", 0, 0, 0, 3, -4]);
  const scale = 100 * 20000 * radiansPerMas;
  assert.ok(Math.abs(east - 3 * scale) < 1e-12);
  assert.ok(Math.abs(north + 4 * scale) < 1e-12);
  assert.equal(radial, 0);
});

test("off-centre motion preserves angular speed and is tangent to the sightline", () => {
  const field = { plx: 8, dec: 24 };
  const sightline = [-3, 5, 130];
  const offset = displacement(field, ["fixture", -3, 5, 5, -12, 9]);
  const dot = offset.reduce((sum, component, i) => sum + component * sightline[i], 0);
  const length = Math.hypot(...sightline) * 15 * 20000 * radiansPerMas;
  assert.ok(Math.abs(dot) < 1e-12);
  assert.ok(Math.abs(Math.hypot(...offset) - length) < 1e-12);
});
