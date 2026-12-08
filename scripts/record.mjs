// Record the real viewer canvas. Interface labels stay outside the canvas.
import { chromium } from "playwright-core";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import "../scripts/build.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const file = new URL("../outputs/Star-Cluster-Explorer.html", import.meta.url)
  .href;
const encoder = process.env.FFMPEG_PATH || "ffmpeg";
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
const output = join(root, "outputs", "Cluster-motion.mp4");
const preview = join(root, "outputs", "Cluster-motion.webp");
const fps = 25,
  frames = 300;
async function encode(args) {
  const child = spawn(
    encoder,
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { stdio: "inherit" },
  );
  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error("FFmpeg exited with " + code);
}
try {
  const page = await browser.newPage({
    viewport: { width: 1056, height: 594 },
    deviceScaleFactor: 1,
  });
  await page.addInitScript(() => {
    const paint = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (this.canvas.id === "sky")
        throw new Error("Text entered a showcase frame");
      return paint.apply(this, args);
    };
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  await page.goto(file, { waitUntil: "load" });
  const press = (selector) =>
    page.locator(selector).evaluate((el) => el.click());
  const sky = page.locator("#sky");
  await press('[data-model="position"]');
  await page.clock.runFor(600);
  // One uninterrupted orbit. Input is delivered through the viewer's camera and model controls.
  const x = 560,
    y = 300;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const stream = spawn(
    encoder,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "-r",
      String(fps),
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      output,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const ended = once(stream, "exit");
  const smooth = (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < frames; i++) {
    if (i === 52) await press("#vectors");
    if (i === 86) await press('[data-model="motion"]');
    if (i === 133) await press('[data-view="motion"]');
    if (i === 184) await press("#rings");
    if (i === 211) await press("#rings");
    if (i === 222) await press('[data-view="space"]');
    if (i === 258) await press("#vectors");
    if (i === 272) await press('[data-model="position"]');
    const angle = smooth(i / 121) - smooth((i - 219) / 79);
    await page.mouse.move(
      x + 181 * angle,
      y + 25 * Math.sin(angle * Math.PI * 0.85),
    );
    await page.clock.runFor(1000 / fps);
    const frame = await sky.evaluate(
      (c) => c.toDataURL("image/png").split(",")[1],
    );
    if (!stream.stdin.write(Buffer.from(frame, "base64")))
      await once(stream.stdin, "drain");
  }
  await page.mouse.up();
  stream.stdin.end();
  const [code] = await ended;
  if (code !== 0 || errors.length)
    throw new Error("Showcase recording failed " + errors.join(", "));
  // GitHub renders an animated image directly in a README. Link it to the full MP4.
  await encode([
    "-i",
    output,
    "-vf",
    "fps=10,scale=600:-2:flags=lanczos",
    "-c:v",
    "libwebp_anim",
    "-q:v",
    "72",
    "-loop",
    "0",
    "-an",
    preview,
  ]);
  console.log(
    `Recorded ${frames / fps} seconds, ${frames} text-free frames, and the README preview.`,
  );
} finally {
  await browser.close();
}
