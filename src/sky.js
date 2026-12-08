function projectVector(x, y, z) {
  const cy = Math.cos(state.yaw),
    sy = Math.sin(state.yaw),
    cp = Math.cos(state.pitch),
    sp = Math.sin(state.pitch);
  const a = cy * x + sy * z,
    b = cp * y - sp * (-sy * x + cy * z),
    depth = sp * y + cp * (-sy * x + cy * z);
  // A small fixed camera roll separates the local frame from the screen edges.
  return [a * 0.98877 + b * 0.14944, b * 0.98877 - a * 0.14944, depth];
}
function trace(ctx, coords, colour, width = 1) {
  ctx.beginPath();
  coords.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
}
function circle(ctx, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function ring(ctx, x, y, r, colour) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.75;
  ctx.stroke();
}
function coordinateGuides(ctx, project, step, w, h) {
  const radius = [step, step * 2, step * 3];
  radius.forEach((r, k) => {
    const pts = [];
    for (let i = 0; i <= 200; i++) {
      const a = (i * Math.PI) / 100;
      pts.push(project(r * Math.cos(a), 0, r * Math.sin(a)));
    }
    ctx.setLineDash(k === 2 ? [2, 5] : []);
    trace(ctx, pts, k === 0 ? "#3e5a7499" : "#435a705c", 0.8);
    ctx.setLineDash([]);
    for (let j = 0; j < 72; j++) {
      const a = (j * Math.PI) / 36,
        d = j % 6 === 0 ? 0.033 : 0.014;
      trace(
        ctx,
        [
          project(r * Math.cos(a), 0, r * Math.sin(a)),
          project(r * (1 + d) * Math.cos(a), 0, r * (1 + d) * Math.sin(a)),
        ],
        "#66809773",
        0.7,
      );
    }
    const label = project(r * 0.72, 0, r * Math.sqrt(1 - 0.72 ** 2));
    ctx.fillStyle = "#849aad";
    ctx.font = "9px Plex, monospace";
    if (label[0] < w - 60 && label[1] < h - 48)
      ctx.fillText(r + " pc", label[0] + 3, label[1] + 13);
  });
  const a = step * 3.13;
  ctx.setLineDash([3, 6]);
  trace(ctx, [project(-a, 0, 0), project(a, 0, 0)], "#54708555", 0.7);
  trace(ctx, [project(0, 0, -a), project(0, 0, a)], "#54708555", 0.7);
  ctx.setLineDash([]);
}
// Proper-motion coordinates keep the same centre and physical scale for every model in a field.
const motionFrames = new Map();
function motionFrame(f) {
  if (motionFrames.has(f.key)) return motionFrames.get(f.key);
  const seeds = experiment.fields[f.key].motion.indices.map((i) => f.stars[i]);
  const quantile = (a, q) => a[Math.floor((a.length - 1) * q)];
  const axes = [PMRA, PMDEC].map((k) =>
    seeds.map((s) => s[k]).sort((a, b) => a - b),
  );
  const centre = axes.map((a) => quantile(a, 0.5));
  const radius = Math.max(
    0.5,
    ...axes.map((a, i) =>
      Math.max(centre[i] - quantile(a, 0.025), quantile(a, 0.975) - centre[i]),
    ),
  );
  const frame = { centre, radius };
  motionFrames.set(f.key, frame);
  return frame;
}
let blend = 0,
  projectionMove = null;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
function changeView(view) {
  state.view = view;
  const end = view === "motion" ? 1 : 0;
  projectionMove = reduceMotion.matches
    ? null
    : { start: performance.now(), from: blend, end };
  if (!projectionMove) blend = end;
  update();
}
function comparisonGroup() {
  const other = state.model === "motion" ? "position" : "motion";
  return new Set(experiment.fields[field().key][other].indices);
}
let changed = new Set();
function sourceVisible(i) {
  if (state.changes) return changed.has(i) || i === state.selected;
  return (
    estimated.has(i) ||
    state.context ||
    (state.rings && field().stars[i][REF]) ||
    i === state.selected
  );
}
let visibilityField = null,
  targetVisibility = [],
  fadeFrom = null,
  fadeStart = 0;
function visibilityAt(i, t) {
  const end = targetVisibility[i] || 0;
  if (!fadeFrom) return end;
  const amount = clamp((t - fadeStart) / 500, 0, 1);
  return fadeFrom[i] + (end - fadeFrom[i]) * amount * (2 - amount);
}
function refreshVisibility() {
  const f = field(),
    next = f.stars.map((_, i) => Number(sourceVisible(i)));
  if (visibilityField === f && next.every((n, i) => n === targetVisibility[i]))
    return;
  const now = performance.now();
  fadeFrom =
    visibilityField === f && !reduceMotion.matches
      ? next.map((_, i) => visibilityAt(i, now))
      : null;
  visibilityField = f;
  targetVisibility = next;
  fadeStart = now;
}
// Rotate the star's own east/north tangent vectors into the field-centred frame.
function tangentDisplacement(f, s) {
  const d = distance(f, s),
    u = [s[EAST] / d, s[NORTH] / d, (1000 / f.plx + s[DEPTH]) / d];
  const dec = (f.dec * Math.PI) / 180,
    c = Math.cos(dec),
    t = Math.sin(dec);
  const e = [c * u[2] - t * u[1], t * u[0], -c * u[0]];
  const length = Math.hypot(...e);
  for (let k = 0; k < 3; k++) e[k] /= length;
  const n = [
    u[1] * e[2] - u[2] * e[1],
    u[2] * e[0] - u[0] * e[2],
    u[0] * e[1] - u[1] * e[0],
  ];
  const factor = (d * 20000 * Math.PI) / (180 * 3600000);
  return e.map((v, k) => factor * (v * s[PMRA] + n[k] * s[PMDEC]));
}
function drawSky() {
  const canvas = $("#sky"),
    { ctx, w, h } = surface(canvas);
  if (!w || !h) return;
  const now = performance.now();
  if (fadeFrom) {
    if (now - fadeStart >= 500 || reduceMotion.matches) fadeFrom = null;
    else schedule();
  }
  let travel = 0;
  if (projectionMove) {
    const t = reduceMotion.matches
      ? 1
      : clamp((performance.now() - projectionMove.start) / 1250, 0, 1);
    const eased = t * t * (3 - 2 * t);
    blend =
      projectionMove.from + (projectionMove.end - projectionMove.from) * eased;
    travel = Math.sin(Math.PI * t) * (projectionMove.end - projectionMove.from);
    if (t === 1) projectionMove = null;
    else schedule();
  }
  const f = field(),
    frame = motionFrame(f);
  const radius = (1000 / f.plx) * Math.tan((2 * Math.PI) / 180);
  const span = Math.min(w * 0.37, h * 0.34) * state.zoom;
  const px = span / radius,
    motionPx = span / frame.radius;
  const cx = w * 0.5,
    cy = h * (w < 620 ? 0.476 : 0.5);
  const project = (x, y, z) => {
    const [a, b, d] = projectVector(x, y, z);
    return [cx + a * px, cy - b * px, d];
  };
  ctx.fillStyle = "#090b10";
  ctx.fillRect(0, 0, w, h);
  const ground = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    Math.max(w, h) * 0.6,
  );
  ground.addColorStop(0, "#101924");
  ground.addColorStop(0.52, "#0c1017");
  ground.addColorStop(1, "#080a0e");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  if (state.guides && blend === 0)
    coordinateGuides(
      ctx,
      project,
      Math.max(2, Math.round((1000 / f.plx) * 0.0165) * 2),
      w,
      h,
    );
  if (state.guides && blend === 1) {
    trace(
      ctx,
      [
        [0, cy],
        [w, cy],
      ],
      "#54667677",
      0.65,
    );
    trace(
      ctx,
      [
        [cx, 0],
        [cx, h],
      ],
      "#54667677",
      0.65,
    );
  }
  projected = [];
  f.stars.forEach((s, i) => {
    const opacity = visibilityAt(i, now);
    if (opacity <= 0.01) return;
    const [sx, sy, z] = project(s[EAST], s[NORTH], s[DEPTH]);
    const mx = cx + (s[PMRA] - frame.centre[0]) * motionPx;
    const my = cy - (s[PMDEC] - frame.centre[1]) * motionPx;
    const dx = mx - sx,
      dy = my - sy;
    const x = sx + blend * dx,
      y = sy + blend * dy;
    if (x < -32 || x > w + 32 || y < -32 || y > h + 32) return;
    projected.push({ x, y, z, i, s, dx, dy, opacity });
  });
  projected.sort((a, b) => b.z - a.z);
  for (const p of projected) {
    const { x, y, s, i } = p,
      member = estimated.has(i);
    ctx.globalAlpha = p.opacity;
    const lum = clamp((18.5 - s[G]) / 13, 0, 1);
    if (state.vectors && blend < 1) {
      const offset = projectVector(...tangentDisplacement(f, s)),
        vx = offset[0] * px * (1 - blend),
        vy = -offset[1] * px * (1 - blend);
      const grad = ctx.createLinearGradient(x, y, x + vx, y + vy);
      grad.addColorStop(0, member ? "#bddcef9c" : "#a8b2bf70");
      grad.addColorStop(1, member ? "#96bddb22" : "#9ea6b515");
      trace(
        ctx,
        [
          [x, y],
          [x + vx, y + vy],
        ],
        grad,
        0.7,
      );
    }
    if (member && s[G] < 13.5) {
      const size = 4 + 21 * lum ** 2,
        glow = ctx.createRadialGradient(x, y, 0, x, y, size);
      glow.addColorStop(0, `rgba(168,207,249,${0.16 + 0.3 * lum})`);
      glow.addColorStop(0.16, `rgba(119,176,232,${0.06 + 0.12 * lum})`);
      glow.addColorStop(0.48, `rgba(93,143,199,${0.025 + 0.035 * lum})`);
      glow.addColorStop(1, "rgba(95,150,220,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - size, y - size, size * 2, size * 2);
    }
    if (Math.abs(travel) > 0.01) {
      const length = Math.hypot(p.dx, p.dy) || 1;
      const trail = (travel * Math.min(22, length * 0.06)) / length;
      trace(
        ctx,
        [
          [x - trail * p.dx, y - trail * p.dy],
          [x, y],
        ],
        member ? "#96bada60" : "#8a949e32",
        0.65,
      );
    }
    const r = 0.68 + 1.86 * lum ** 1.65;
    if (!state.changes || member)
      circle(
        ctx,
        x,
        y,
        r,
        member
          ? `rgba(208,231,251,${0.64 + lum * 0.36})`
          : `rgba(168,174,183,${0.32 + lum * 0.45})`,
      );
    if (member && s[G] < 9.7) {
      const size = 2.1 + (9.7 - s[G]) * 0.95;
      trace(
        ctx,
        [
          [x - size, y],
          [x + size, y],
        ],
        "#d8eaff99",
        0.65,
      );
      trace(
        ctx,
        [
          [x, y - size * 0.8],
          [x, y + size * 0.8],
        ],
        "#d8eaff88",
        0.65,
      );
      circle(ctx, x, y, r * 0.58, "#f7fbff");
    }
    if (state.rings && s[REF]) ring(ctx, x, y, r + 2.5, "#b7d1e48c");
    if (state.changes && !member) ring(ctx, x, y, r + 1.8, "#a8b1bd88");
    if (i === state.selected) {
      ring(ctx, x, y, 9, "#f1f7fc");
      ring(ctx, x, y, 12, "#9ac7e677");
    }
  }
  ctx.globalAlpha = 1;
  const pixelUnit = state.view === "space" ? px : motionPx;
  const unit =
    [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50]
      .filter((s) => s * pixelUnit <= 56)
      .pop() || 0.025;
  $("#scale").innerHTML =
    `<i class="ruler" style="width:${unit * pixelUnit}px"></i>${unit} ${state.view === "space" ? "pc" : "mas/yr"}`;
  $("#axes-note").textContent =
    state.view === "motion"
      ? `μα* → ${frame.centre[0].toFixed(1)}  ·  μδ ↑ ${frame.centre[1].toFixed(1)} at centre`
      : "";
}

function attachSky() {
  const canvas = $("#sky");
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {
      x: e.clientX,
      y: e.clientY,
      yaw: state.yaw,
      pitch: state.pitch,
      moved: false,
    };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.moved ||= Math.hypot(dx, dy) > 3;
    if (drag.moved && state.view === "space") {
      state.yaw = drag.yaw + dx * 0.008;
      state.pitch = clamp(drag.pitch + dy * 0.008, -1.55, 1.55);
      schedule();
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!drag || !e.isPrimary) return;
    if (!drag.moved) {
      const box = canvas.getBoundingClientRect();
      selectSource(pick(projected, e.clientX - box.left, e.clientY - box.top));
    }
    drag = null;
  });
  canvas.addEventListener("lostpointercapture", () => {
    drag = null;
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.002));
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    const commands = {
      ArrowLeft: () => (state.yaw -= 0.1),
      ArrowRight: () => (state.yaw += 0.1),
      ArrowUp: () => (state.pitch = clamp(state.pitch + 0.1, -1.55, 1.55)),
      ArrowDown: () => (state.pitch = clamp(state.pitch - 0.1, -1.55, 1.55)),
      "+": () => zoom(1.2),
      "=": () => zoom(1.2),
      "-": () => zoom(1 / 1.2),
      Home: cameraHome,
      Enter: () => stepSource(1),
      Escape: () => selectSource(null),
    };
    if (state.view === "motion" && e.key.startsWith("Arrow")) return;
    if (commands[e.key]) {
      e.preventDefault();
      commands[e.key]();
      schedule();
    }
  });
}
