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
  assert.equal(await element("field-title").innerText(), "Pleiades");
  assert.ok(
    await page.evaluate(() =>
      [...document.fonts].every((font) => font.status === "loaded"),
    ),
  );
  await capture("01-Pleiades");
  for (const [idx, f] of fields.entries()) {
    await button("Select " + f.name).click();
    for (const mode of ["position", "motion", "xd"]) {
      await page.locator('[data-model="' + mode + '"]').click();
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
      assert.equal(
        await element("split").innerText(),
        mode === "xd"
          ? "Context field"
          : f.split === "tuning"
            ? "Tuning field"
            : "Held-out field",
      );
    }
    assert.equal(
      await page.locator(".field-choice").nth(idx).getAttribute("aria-pressed"),
      "true",
    );
  }
  await element("ambiguity").click();
  assert.match(
    await element("source-membership").innerText(),
    /Model probability/,
  );
  await element("benchmark-link").click();
  for (const ref of ["alfonso", "huntReffert"]) {
    await element("reference-choice").selectOption(ref);
    const rows = page.locator("#benchmark-detail tbody tr");
    assert.equal(await rows.count(), 6);
    const first = benchmark.fields.ic2391.scores[ref];
    assert.equal(
      await rows.first().locator("td").nth(2).innerText(),
      first.xd.f1.toFixed(3),
    );
  }
  await page.keyboard.press("Escape");
  await page.locator('[data-model="motion"]').click();
  await button("Select Pleiades").click();
  await waitPaint();
  const original = await imageHash(),
    box = await element("sky").boundingBox();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.52);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.59, box.y + box.height * 0.55, {
    steps: 5,
  });
  await page.mouse.up();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await button("Reset camera").click();
  await waitPaint();
  assert.equal(await imageHash(), original);
  await button("Zoom in").click();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await element("sky").focus();
  await page.keyboard.press("Home");
  await waitPaint();
  assert.equal(await imageHash(), original);
  await page.keyboard.press("ArrowRight");
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await page.keyboard.press("Enter");
  assert.equal(await element("source-pop").isVisible(), true);
  await page.keyboard.press("Escape");
  assert.equal(await element("source-pop").isVisible(), false);
  await page.keyboard.press("Home");
  await waitPaint();
  await button("Coordinate guides").click();
  await waitPaint();
  assert.notEqual(await imageHash(), original);
  await button("Coordinate guides").click();
  await element("rings").click();
  assert.equal(await element("rings").getAttribute("aria-pressed"), "true");
  await element("rings").click();
  await button("Inspect a disagreement").click();
  assert.equal(await element("source-pop").isVisible(), true);
  const a = await element("source-id").innerText();
  await button("Inspect a disagreement").click();
  assert.notEqual(await element("source-id").innerText(), a);
  await button("Experiment").click();
  assert.equal(await page.getByRole("dialog").isVisible(), true);
  await button("Locate this star ↗").click();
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
  await capture("02-Motion-comparison");
  // Exercise an actual plotted star in sky coordinates, with the reset camera.
  await button("Clear selected source").click();
  await waitPaint();
  const target = fields[0].stars.find((r) => r[0] === "65242412949567488");
  const [sx, sy, sz] = target.slice(1, 4),
    yaw = -0.15,
    pitch = 0.31;
  const aa = Math.cos(yaw) * sx + Math.sin(yaw) * sz,
    bb =
      Math.cos(pitch) * sy -
      Math.sin(pitch) * (-Math.sin(yaw) * sx + Math.cos(yaw) * sz);
  const scale =
    Math.min(box.width * 0.32, box.height * 0.34) /
    ((1000 / fields[0].plx) * Math.tan((2 * Math.PI) / 180));
  await page.mouse.click(
    box.x + box.width * 0.545 + (aa * 0.98877 + bb * 0.14944) * scale,
    box.y + box.height * 0.52 - (bb * 0.98877 - aa * 0.14944) * scale,
  );
  assert.equal(await element("source-id").innerText(), "DR3 " + target[0]);
  await element("plot").focus();
  await page.keyboard.press("ArrowRight");
  assert.notEqual(await element("source-id").innerText(), "DR3 " + target[0]);
  await button("Chart definitions").click();
  await page.keyboard.press("Escape");
  assert.ok(
    await button("Chart definitions").evaluate(
      (el) => document.activeElement === el,
    ),
  );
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
      "layout overflow at " + width,
    );
    assert.ok((await element("sky").boundingBox()).height > 250);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await waitPaint();
  await capture("03-Compact", true);
  await button("Select IC 2602").tap();
  assert.equal(await element("field-title").innerText(), "IC 2602");
  await element("ambiguity").click();
  assert.equal(await element("source-pop").isVisible(), true);
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
  console.log(
    "Passed offline file, twelve metric states, two benchmark references, camera drag/keys/zoom/reset, source picking, catalogue overlays, linked charts, dialogs and six viewport sizes.",
  );
} finally {
  await browser.close();
  await rm(isolated, { recursive: true, force: true });
}
