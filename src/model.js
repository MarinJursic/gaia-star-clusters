// Positional schema of the compact, versioned data/sample.json format.
const ID = 0,
  EAST = 1,
  NORTH = 2,
  DEPTH = 3,
  PMRA = 4,
  PMDEC = 5,
  G = 6,
  COLOUR = 7,
  SIGMA_D = 8,
  REF = 9;
const data = JSON.parse(document.querySelector("#observations").textContent);
const experiment = JSON.parse(
  document.querySelector("#experiment").textContent,
);
const posteriorFits = JSON.parse(
  document.querySelector("#posteriors").textContent,
);
const benchmark = JSON.parse(
  document.querySelector("#benchmark-scores").textContent,
);
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const state = {
  field: 0,
  model: "motion",
  plot: "cmd",
  rings: false,
  guides: false,
  context: false,
  vectors: false,
  changes: false,
  view: "space",
  selected: null,
  zoom: 1,
  yaw: -0.62,
  pitch: 0.36,
};
let estimated = new Set(),
  projected = [],
  chartPoints = [],
  scheduled = false;
const field = () => data.fields[state.field];
const fit = () =>
  state.model === "xd"
    ? posteriorFits[field().key]
    : experiment.fields[field().key][state.model];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const number = (value) => value.toLocaleString("en-US");
const distance = (f, s) =>
  Math.hypot(s[EAST], s[NORTH], 1000 / f.plx + s[DEPTH]);
const absG = (f, s) => s[G] - 5 * Math.log10(distance(f, s) / 10);
const announce = (message) => {
  $("#announcement").textContent = message;
};
function surface(canvas) {
  const box = canvas.getBoundingClientRect(),
    w = box.width,
    h = box.height;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    drawSky();
    if (!$("#measurements").hidden) drawChart();
  });
}
function cameraHome() {
  Object.assign(state, { yaw: -0.62, pitch: 0.36, zoom: 1 });
  schedule();
}
function zoom(factor) {
  state.zoom = clamp(state.zoom * factor, 0.32, 4);
  schedule();
}
function pick(points, x, y, max = 13) {
  let nearest = null,
    best = max * max;
  for (const p of points) {
    const ds = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (ds < best) {
      best = ds;
      nearest = p.i;
    }
  }
  return nearest;
}
function stepSource(delta) {
  const available =
    document.activeElement === $("#plot") ? chartPoints : projected;
  if (!available.length) return;
  const ids = available.map((p) => p.i).sort((a, b) => a - b);
  const index = ids.indexOf(state.selected);
  selectSource(
    ids[
      ((index < 0 && delta < 0 ? 0 : index) + delta + ids.length) % ids.length
    ],
  );
}
