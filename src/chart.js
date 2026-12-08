function niceDomain(values, ticks = 4) {
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const approx = Math.max((hi - lo) / ticks, 0.1);
  const unit = 10 ** Math.floor(Math.log10(approx));
  const inc = ([1, 2, 2.5, 5, 10].find((v) => v * unit >= approx) ?? 10) * unit;
  const min = Math.floor(lo / inc) * inc,
    max = Math.max(min + inc, Math.ceil(hi / inc) * inc);
  const marks = [];
  for (let i = min; i <= max + 0.01 * inc; i += inc)
    marks.push(Number(i.toFixed(3)));
  return { min, max, marks };
}
function drawChart() {
  const { ctx, w, h } = surface($("#plot"));
  if (!w || !h) return;
  const f = field(),
    cmd = state.plot === "cmd",
    margin = { l: 46, r: 10, t: 13, b: 35 };
  const width = w - margin.l - margin.r,
    height = h - margin.t - margin.b;
  const values = f.stars.map((s) =>
    cmd ? [s[COLOUR], absG(f, s)] : [s[PMRA], s[PMDEC]],
  );
  const domains = [0, 1].map((axis) => {
    let vals = values.map((pair) => pair[axis]).sort((a, b) => a - b);
    // Keep the central 96% on each motion axis legible. Always include a selected source.
    if (!cmd) {
      vals = vals.slice(
        Math.floor(vals.length * 0.02),
        Math.ceil(vals.length * 0.98),
      );
      if (state.selected !== null) vals.push(values[state.selected][axis]);
    }
    return niceDomain(vals, 3);
  });
  const [dx, dy] = domains;
  const x = (v) => margin.l + ((v - dx.min) / (dx.max - dx.min)) * width;
  const y = (v) =>
    margin.t +
    (cmd
      ? (v - dy.min) / (dy.max - dy.min)
      : (dy.max - v) / (dy.max - dy.min)) *
      height;
  ctx.font = "9px Plex, monospace";
  ctx.fillStyle = "#a5afbb";
  dx.marks.forEach((t) => {
    const at = x(t);
    trace(
      ctx,
      [
        [at, margin.t],
        [at, h - margin.b],
      ],
      "#303944",
      0.7,
    );
    ctx.textAlign = "center";
    ctx.fillText(String(t), at, h - margin.b + 13);
  });
  dy.marks.forEach((t) => {
    const at = y(t);
    trace(
      ctx,
      [
        [margin.l, at],
        [w - margin.r, at],
      ],
      "#303944",
      0.7,
    );
    ctx.textAlign = "right";
    ctx.fillText(String(t), margin.l - 6, at + 3);
  });
  const plotted = values
    .map(([a, b], i) => ({ x: x(a), y: y(b), i }))
    .filter(
      (p) =>
        p.x >= margin.l - 0.01 &&
        p.x <= w - margin.r + 0.01 &&
        p.y >= margin.t - 0.01 &&
        p.y <= h - margin.b + 0.01,
    );
  chartPoints = plotted;
  for (const member of [false, true])
    for (const p of plotted) {
      if (estimated.has(p.i) !== member) continue;
      circle(
        ctx,
        p.x,
        p.y,
        member ? 1.45 : 1.04,
        member ? "#a4d5ffd9" : "#8c929c88",
      );
      if (state.rings && f.stars[p.i][REF])
        ring(ctx, p.x, p.y, 2.15, "#b9d1e34d");
    }
  const picked = plotted.find((p) => p.i === state.selected);
  if (picked) {
    ring(ctx, picked.x, picked.y, 5.5, "white");
    ring(ctx, picked.x, picked.y, 7, "#aad4ff");
  }
  ctx.fillStyle = "#b9c3cf";
  ctx.font = "10px DM, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    cmd ? "BP − RP (mag)" : "μα* (mas/yr)",
    margin.l + width / 2,
    h - 3,
  );
  ctx.save();
  ctx.translate(10, margin.t + height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(cmd ? "Absolute G (mag)" : "μδ (mas/yr)", 0, 0);
  ctx.restore();
  ctx.textAlign = "left";
  const excluded = values.length - plotted.length;
  $("#plot").setAttribute(
    "aria-label",
    (cmd ? "Colour–magnitude" : "Proper motion") +
      " plot, " +
      plotted.length +
      " sources in view. Enter or arrow keys inspect a source.",
  );
  $("#plot-range").textContent = excluded
    ? number(excluded) + " sources outside motion axes"
    : "";
}
function attachPlot() {
  const plot = $("#plot");
  plot.addEventListener("click", (e) => {
    const b = plot.getBoundingClientRect();
    const i = pick(chartPoints, e.clientX - b.left, e.clientY - b.top, 10);
    if (i !== null) selectSource(i);
  });
  plot.addEventListener("keydown", (e) => {
    if (["Enter", "ArrowRight", "ArrowLeft", "Escape"].includes(e.key)) {
      e.preventDefault();
      e.key === "Escape"
        ? selectSource(null)
        : stepSource(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
}
