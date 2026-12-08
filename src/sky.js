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
function halo(ctx, x, y, r, brightness, member) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  const rgb = member ? "104,173,255" : "172,194,225";
  grad.addColorStop(0, "rgba(" + rgb + "," + brightness + ")");
  grad.addColorStop(0.21, "rgba(" + rgb + "," + brightness * 0.54 + ")");
  grad.addColorStop(1, "rgba(" + rgb + ",0)");
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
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
function orientation(ctx, w, h) {
  const x = w < 520 ? 28 : 41,
    y = h - 80;
  ctx.font = "9px Plex, monospace";
  [
    [1, 0, 0, "E"],
    [0, 1, 0, "N"],
    [0, 0, 1, "D"],
  ].forEach(([a, b, c, label]) => {
    const v = projectVector(a, b, c);
    const end = [x + v[0] * 22, y - v[1] * 22];
    trace(ctx, [[x, y], end], "#8099ad", 0.8);
    ctx.fillStyle = "#a1b3c2";
    ctx.fillText(label, end[0] + 2, end[1] - 1);
  });
}
function drawSky() {
  const { ctx, w, h } = surface($("#sky"));
  if (!w || !h) return;
  const f = field(),
    mobile = w < 550;
  const px =
    (Math.min(w * (mobile ? 0.37 : 0.32), h * (mobile ? 0.264 : 0.34)) /
      ((1000 / f.plx) * Math.tan((2 * Math.PI) / 180))) *
    state.zoom;
  const cx = w * (mobile ? 0.5 : 0.545),
    cy = h * (mobile ? 0.555 : 0.52);
  const project = (x, y, z) => {
    const [a, b, c] = projectVector(x, y, z);
    return [cx + a * px, cy - b * px, c];
  };
  const step = Math.max(2, Math.round(((1000 / f.plx) * 0.033) / 2) * 2);
  if (state.guides) coordinateGuides(ctx, project, step, w, h);
  projected = f.stars
    .map((s, i) => {
      const [x, y, z] = project(s[EAST], s[NORTH], s[DEPTH]);
      return { x, y, z, i, s };
    })
    .filter((p) => p.x > -16 && p.y > -16 && p.x < w + 16 && p.y < h + 16)
    .sort((a, b) => b.z - a.z);
  // All light is centred on measured sources. Radii depend on G, never distance to the camera.
  for (const p of projected) {
    const g = p.s[G],
      inside = estimated.has(p.i);
    if (g < 11.5) {
      const light = clamp((12 - g) / 7, 0, 1);
      halo(ctx, p.x, p.y, 4 + light * 23, 0.06 + light * 0.29, inside);
    }
  }
  let brightest = null;
  for (const p of projected) {
    const { x, y, i, s } = p,
      member = estimated.has(i),
      lum = clamp((18.5 - s[G]) / 13, 0, 1);
    const r = (member ? 0.73 : 0.62) + 1.55 * lum ** 2;
    if (state.rings && s[REF])
      ring(
        ctx,
        x,
        y,
        r + 1.55,
        "rgba(169,207,236," + (0.18 + lum * 0.27) + ")",
      );
    circle(
      ctx,
      x,
      y,
      r,
      member
        ? "rgba(181,221,255," + (0.6 + lum * 0.4) + ")"
        : "rgba(186,187,190," + (0.44 + lum * 0.48) + ")",
    );
    if (s[G] < 10.4) {
      const size = 2.8 + 1.25 * (10.4 - s[G]);
      trace(
        ctx,
        [
          [x - size, y],
          [x + size, y],
        ],
        "#d6ebffc9",
        0.7,
      );
      trace(
        ctx,
        [
          [x, y - size * 0.8],
          [x, y + size * 0.8],
        ],
        "#d6ebffc9",
        0.7,
      );
      circle(ctx, x, y, Math.max(1, r * 0.78), "#f4fcff");
    }
    if (!brightest || s[G] < brightest.s[G]) brightest = p;
  }
  const chosen = projected.find((p) => p.i === state.selected);
  if (chosen) {
    ring(ctx, chosen.x, chosen.y, 9, "#deefff");
    ring(ctx, chosen.x, chosen.y, 12, "#8dc6eb80");
  } else if (state.selected === null && brightest && state.guides) {
    const { x, y, s } = brightest;
    const dx = x > w * 0.72 ? -1 : 1,
      tx = x + dx * (mobile ? 38 : 62),
      ty = y - 28;
    if (ty > h * 0.25 && tx > 60 && tx < w - 70) {
      trace(
        ctx,
        [
          [x + dx * 5, y - 4],
          [x + dx * 18, ty],
          [tx, ty],
        ],
        "#9bb4c480",
        0.7,
      );
      ctx.font = "10px Plex, monospace";
      ctx.fillStyle = "#bdccd6";
      ctx.textAlign = dx === 1 ? "left" : "right";
      ctx.fillText("G " + s[G].toFixed(2) + " mag", tx + dx * 4, ty + 3);
      ctx.textAlign = "left";
    }
  }
  if (state.guides) orientation(ctx, w, h);
  const scale =
    [0.25, 0.5, 1, 2, 5, 10, 20, 50].filter((s) => s * px <= 65).pop() || 0.1;
  $("#scale").innerHTML =
    '<i class="ruler" style="width:' + scale * px + 'px"></i>' + scale + " pc";
}
function thumbnail(canvas, f) {
  const { ctx, w, h } = surface(canvas);
  if (!w || !h) return;
  const pc = (1000 / f.plx) * Math.tan((2 * Math.PI) / 180),
    mult = (w * 0.44) / pc;
  for (const s of f.stars.filter((s) => s[REF])) {
    const x = w / 2 + s[EAST] * mult,
      y = h / 2 - s[NORTH] * mult;
    circle(
      ctx,
      x,
      y,
      s[G] < 11 ? 1.05 : 0.5,
      "rgba(166,207,242," + (s[G] < 13 ? 0.82 : 0.35) + ")",
    );
  }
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
    if (drag.moved) {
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
    if (commands[e.key]) {
      e.preventDefault();
      commands[e.key]();
      schedule();
    }
  });
}
