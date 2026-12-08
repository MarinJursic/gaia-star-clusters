import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { readFile, mkdtemp, copyFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import "../scripts/build.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const file = path.join(root, "outputs", "Star-Cluster-Explorer.html");
const isolated = await mkdtemp(path.join(os.tmpdir(), "gaia-offline-"));
const isolatedFile = path.join(isolated, "viewer.html");
await copyFile(file, isolatedFile);
const standaloneURL = pathToFileURL(isolatedFile).href;
const fields = JSON.parse(
  await readFile(path.join(root, "data/sample.json")),
).fields;
const results = JSON.parse(
  await readFile(path.join(root, "data/results.json")),
);
const posteriorFits = JSON.parse(
  await readFile(path.join(root, "data/posteriors.json")),
);
const benchmark = JSON.parse(
  await readFile(path.join(root, "data/benchmark/scores.json")),
);
const snapshot = process.argv.includes("--capture");
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
  deviceScaleFactor: 1,
  hasTouch: true,
});
const page = await context.newPage(),
  errors = [],
  requests = [];
page.setDefaultTimeout(5000);
page.on("pageerror", (err) => errors.push(err.message));
page.on("request", (req) => {
  if (req.url() !== standaloneURL && !req.url().startsWith("data:"))
    requests.push(req.url());
});
const button = (name) => page.getByRole("button", { name, exact: true });
const element = (id) => page.locator("#" + id);
const waitPaint = () =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const imageHash = () => element("sky").evaluate((c) => c.toDataURL());
async function capture(name, fullPage = false) {
  if (snapshot) {
    await waitPaint();
    await page.screenshot({
      path: path.join(root, "outputs", name + ".png"),
      fullPage,
    });
  }
}
try {
  await context.setOffline(true);
  await page.goto(standaloneURL);
  await page.evaluate(() => document.fonts.ready);
  await waitPaint();
  const sheet = element("measurements");
  async function openSheet() {
    if (!(await sheet.isVisible())) await element("inspect").click();
  }
  async function closeSheet() {
    if (await sheet.isVisible()) await element("dismiss").click();
  }
  assert.equal(await sheet.isVisible(), false);
  assert.equal(await element("field-title").innerText(), "Pleiades");
  assert.match(
    await element("field-meta").innerText(),
    /817 predicted members/,
  );
  assert.ok(
    await page.evaluate(() =>
      [...document.fonts].every((font) => font.status === "loaded"),
    ),
  );
  await capture("01-Pleiades");
  await openSheet();
  for (const f of fields) {
    await element("fields").selectOption(f.key);
    for (const mode of ["position", "motion", "xd"]) {
      await page.locator(`[data-model="${mode}"]`).click();
      const m = (
        mode === "xd" ? posteriorFits[f.key] : results.fields[f.key][mode]
      ).metrics;
      assert.equal(await element("score").innerText(), m.f1.toFixed(3));
      assert.equal(
        await element("recovered").innerText(),
        m.recovered + " / " + m.reference,
      );
      assert.equal(await element("extra").innerText(), String(m.extra));
      assert.equal(await element("missed").innerText(), String(m.missed));
      assert.match(
        await element("field-meta").innerText(),
        new RegExp(m.estimated + " predicted members"),
      );
      assert.equal(
        await element("split").innerText(),
        mode === "xd"
          ? "Context field"
          : f.split === "tuning"
            ? "Tuning field"
            : "Held-out field",
      );
    }
  }
  await element("ambiguity").click();
  assert.match(
    await element("source-membership").innerText(),
    /Model probability/,
  );
  assert.equal(await sheet.isVisible(), false);
  await openSheet();
  await element("benchmark-link").click();
  for (const ref of ["alfonso", "huntReffert"]) {
    await element("reference-choice").selectOption(ref);
    const rows = page.locator("#benchmark-detail tbody tr");
    assert.equal(await rows.count(), 6);
    assert.equal(
      await rows.first().locator("td").nth(2).innerText(),
      benchmark.fields.ic2391.scores[ref].xd.f1.toFixed(3),
    );
  }
  await page.keyboard.press("Escape");
  assert.equal(await sheet.isVisible(), true);
  await element("fields").selectOption("pleiades");
  await page.locator('[data-model="motion"]').click();
  await closeSheet();
  await waitPaint();
  const original = await imageHash(),
    box = await element("sky").boundingBox();
  await page.mouse.move(box.width * 0.51, box.height * 0.52);
  await page.mouse.down();
  await page.mouse.move(box.width * 0.61, box.height * 0.56, { steps: 5 });
  await page.mouse.up();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await element("sky").focus();
  await page.keyboard.press("Home");
  await waitPaint();
  assert.equal(await imageHash(), original);
  await page.keyboard.press("ArrowRight");
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  assert.match(
    await element("source-membership").innerText(),
    /In estimated group/,
  );
  await page.keyboard.press("Escape");
  assert.equal(await element("source-pop").isVisible(), false);
  await openSheet();
  for (const control of ["context", "rings", "changes", "vectors"]) {
    await element(control).check();
    await waitPaint();
    assert.notEqual(await imageHash(), original);
    if (control === "changes") {
      assert.match(await element("field-meta").innerText(), /105 changes/);
      assert.equal(await element("context").isDisabled(), true);
    }
    await element(control).uncheck();
    await waitPaint();
    assert.equal(await imageHash(), original);
  }
  await button("Coordinate guides").click();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await button("Coordinate guides").click();
  await element("zoom-in").click();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await element("reset").click();
  await waitPaint();
  assert.equal(await imageHash(), original);
  await element("notes").click();
  await element("locate-example").click();
  assert.equal(await sheet.isVisible(), false);
  assert.match(await element("source-id").innerText(), /65242412949567488/);
  assert.match(
    await element("source-membership").innerText(),
    /In estimated group/,
  );
  await page.locator('[data-model="motion"]').click();
  assert.match(
    await element("source-membership").innerText(),
    /Outside estimated group/,
  );
  await openSheet();
  await page.locator('[data-plot="pm"]').click();
  await element("plot").focus();
  await page.keyboard.press("ArrowRight");
  assert.doesNotMatch(
    await element("source-id").innerText(),
    /65242412949567488/,
  );
  await element("plot-info").click();
  await page.keyboard.press("Escape");
  assert.ok(
    await element("plot-info").evaluate((el) => document.activeElement === el),
  );
  await closeSheet();
  await element("clear").click();
  await openSheet();
  await element("vectors").check();
  await closeSheet();
  await waitPaint();
  await capture("02-Motion-comparison");
  await openSheet();
  await element("vectors").uncheck();
  await closeSheet();
  await page.locator('[data-view="motion"]').click();
  await waitPaint();
  assert.match(await element("scale").innerText(), /mas\/yr/);
  assert.notEqual(await imageHash(), original);
  await openSheet();
  assert.equal(await element("vectors").isDisabled(), true);
  await closeSheet();
  await page.locator('[data-view="space"]').click();
  await waitPaint();
  assert.equal(await imageHash(), original);
  // Pick a real member using its measured coordinates and the default camera.
  const picked = results.fields.pleiades.motion.indices
    .map((i) => fields[0].stars[i])
    .filter((s) => Math.hypot(...s.slice(1, 4)) < 3)
    .sort((a, b) => a[6] - b[6])[0];
  const [x, y, z] = picked.slice(1, 4),
    ya = -0.62,
    pi = 0.36;
  const a = Math.cos(ya) * x + Math.sin(ya) * z,
    b =
      Math.cos(pi) * y - Math.sin(pi) * (-Math.sin(ya) * x + Math.cos(ya) * z);
  const px =
    Math.min(box.width * 0.37, box.height * 0.34) /
    ((1000 / fields[0].plx) * Math.tan((2 * Math.PI) / 180));
  await page.mouse.click(
    box.width * 0.5 + (a * 0.98877 + b * 0.14944) * px,
    box.height * 0.5 - (b * 0.98877 - a * 0.14944) * px,
  );
  assert.equal(await element("source-id").innerText(), "DR3 " + picked[0]);
  for (const [width, height] of [
    [1280, 800],
    [1024, 768],
    [820, 1180],
    [768, 1024],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await waitPaint();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow at " + width,
    );
    assert.equal(await element("sky").evaluate((c) => c.clientWidth), width);
    await openSheet();
    assert.ok(await element("dismiss").isVisible());
    await closeSheet();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await waitPaint();
  await capture("03-Compact");
  await element("fields").selectOption("ic2602");
  await openSheet();
  await element("ambiguity").tap();
  assert.equal(await element("field-title").innerText(), "IC 2602");
  assert.equal(await element("source-pop").isVisible(), true);
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
  console.log(
    "Passed twelve model states, two references, membership filters, proper-motion projection and vectors, linked selection, orbit and six responsive layouts offline.",
  );
} finally {
  await browser.close();
  await rm(isolated, { recursive: true, force: true });
}
