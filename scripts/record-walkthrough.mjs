// Film the public controls of the standalone viewer, synchronized with the original narration.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import "./build.mjs";

const path = (name) => fileURLToPath(new URL("../" + name, import.meta.url));
const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
const fps = 20;
const file = path("outputs/Membership-walkthrough.mp4");
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 896, height: 600 },
    deviceScaleFactor: 1.5,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  await page.goto(
    new URL("../outputs/Star-Cluster-Explorer.html", import.meta.url).href,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(250);
  // Screenshots omit the OS pointer. Draw only the pointer, driven by real mouse events.
  await page.evaluate(() => {
    const pointer = document.createElement("div");
    pointer.setAttribute("aria-hidden", "true");
    pointer.style.cssText =
      "position:fixed;left:0;top:0;width:17px;height:22px;z-index:100;pointer-events:none;filter:drop-shadow(0 1px 2px #000);transform:translate(-30px,-30px)";
    pointer.innerHTML =
      '<svg width="17" height="22" viewBox="0 0 17 22"><path d="M1 1L1 17L5 13L9 20L12 18L8 12L15 12Z" fill="#fafafa" stroke="#131a21" stroke-width="1.2"/></svg>';
    document.body.append(pointer);
    addEventListener("pointermove", (e) => {
      pointer.style.transform =
        "translate(" + e.clientX + "px," + e.clientY + "px)";
    });
  });
  encoder = spawn(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-i",
      path("assets/walkthrough-narration.flac"),
      "-i",
      path("assets/walkthrough.vtt"),
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-map",
      "2:s",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-af",
      "volume=-1.6dB",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-c:s",
      "mov_text",
      "-metadata:s:s:0",
      "language=eng",
      "-disposition:s:0",
      "0",
      "-movflags",
      "+faststart",
      file,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "exit");
  let frame = 0;
  let pointer = { x: 510, y: 335 };
  await page.mouse.move(pointer.x, pointer.y);
  const target = (t) => Math.round(t * fps);
  async function write(buffer) {
    if (!encoder.stdin.write(buffer)) await once(encoder.stdin, "drain");
    frame++;
  }
  async function until(t, step, still = false) {
    let buffer;
    const start = frame,
      end = target(t);
    while (frame < end) {
      if (step) await step((frame - start + 1) / (end - start));
      await page.clock.runFor(1000 / fps);
      if (!still || !buffer) buffer = await page.screenshot();
      await write(buffer);
    }
  }
  async function centre(selector) {
    const rect = await page.locator(selector).boundingBox();
    assert.ok(rect, selector + " is visible");
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }
  async function move(to, t) {
    const from = pointer;
    pointer = typeof to === "string" ? await centre(to) : to;
    await until(t, async (p) => {
      const k = p * p * (3 - 2 * p);
      await page.mouse.move(
        from.x + (pointer.x - from.x) * k,
        from.y + (pointer.y - from.y) * k,
      );
    });
  }
  async function click() {
    await page.mouse.click(pointer.x, pointer.y);
  }
  const text = (selector) => page.locator(selector).innerText();
  const still = (t) => until(t, null, true);
  await still(1.05);
  await move('[data-model="position"]', 1.9);
  await click();
  await until(2.55);
  assert.match(await text("#field-meta"), /844 predicted/);
  // Measured example in the recorded camera at this viewport. Guard against picking a different source.
  await move({ x: 440.75, y: 291.95 }, 3.55);
  await click();
  assert.equal(await text("#source-id"), "DR3 65242412949567488");
  assert.match(await text("#source-membership"), /^In estimated group/);
  await still(6.7);
  await move("#inspect", 7.6);
  await click();
  await move({ x: 670, y: 358 }, 8.3);
  // Scroll the real sheet to the portion showing listed and unlisted estimates.
  await until(9.4, async () => {
    await page.mouse.wheel(0, 15);
  });
  await until(9.65);
  const evidence = await centre("#recovered");
  const isExposed = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.id === "recovered",
    evidence,
  );
  assert.ok(isExposed, "the catalogue count is visible to the viewer");
  assert.equal(await text("#recovered"), "723 / 770");
  assert.equal(await text("#extra"), "121");
  // Point just outside the digits to keep the value legible.
  await move({ x: evidence.x - 55, y: evidence.y }, 10.1);
  await still(11.9);
  await move('[data-model="motion"]', 13.25);
  await click();
  await until(13.9);
  assert.match(await text("#source-membership"), /^Outside estimated group/);
  assert.equal(await text("#recovered"), "758 / 770");
  assert.equal(await text("#extra"), "59");
  const status = await centre("#source-membership");
  await move({ x: status.x, y: status.y + 13 }, 14.55);
  await still(16);
  await move({ x: evidence.x - 55, y: evidence.y }, 17.0);
  await still(20.7);
  await move("#dismiss", 21.3);
  await click();
  await move("#clear", 22.1);
  await click();
  await move('[data-view="motion"]', 23.45);
  await click();
  await until(25);
  assert.match(await text("#scale"), /mas\/yr/);
  await move({ x: 715, y: 420 }, 25.55);
  await still(28);
  assert.deepEqual(errors, []);
  encoder.stdin.end();
  const [code] = await done;
  assert.equal(code, 0, "FFmpeg completed the MP4");
  const preview = spawn(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y", "-i", file, "-an", "-sn",
    "-vf", "fps=8,scale=768:-2:flags=lanczos", "-c:v", "libwebp_anim",
    "-q:v", "76", "-loop", "0", path("outputs/Membership-walkthrough.webp"),
  ], { stdio: "inherit" });
  const [previewCode] = await once(preview, "exit");
  assert.equal(previewCode, 0, "FFmpeg completed the README preview");
  console.log(
    "Recorded 28 seconds, the example star’s membership change and both verified catalogue counts.",
  );
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}
