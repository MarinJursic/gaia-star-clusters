const strokes = {
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1.4 7.3M4 4v6h6"/>',
  orbit:
    '<ellipse cx="12" cy="12" rx="10" ry="4.3" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2"/>',
  sliders:
    '<path d="M4 6h5m5 0h6M4 12h10m5 0h1M4 18h3m5 0h8"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  drag: '<path d="M3 12h18m-3-3 3 3-3 3M6 9l-3 3 3 3M12 3v18m-3-3 3 3 3-3M9 6l3-3 3 3"/>',
};
for (const el of $$("[data-icon]"))
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    strokes[el.dataset.icon] +
    "</svg>";
function sourceDescription(s, i) {
  return (
    (estimated.has(i) ? "In estimated group" : "Outside estimated group") +
    " · " +
    (s[REF] ? "Catalogued member" : "Unlisted in reference") +
    (state.model === "xd"
      ? " · Model probability " +
        (100 * fit().probabilities[i]).toFixed(1) +
        "%"
      : "")
  );
}
function selectSource(i) {
  state.selected = i;
  refreshVisibility();
  $("#source-pop").hidden = i === null;
  if (i !== null) {
    const s = field().stars[i],
      d = distance(field(), s);
    $("#source-id").textContent = "DR3 " + s[ID];
    $("#source-values").textContent =
      d.toFixed(1) +
      " ± " +
      s[SIGMA_D].toFixed(1) +
      " pc  ·  G " +
      s[G].toFixed(2) +
      " mag";
    $("#source-motion").textContent =
      "μα* " + s[PMRA].toFixed(2) + " · μδ " + s[PMDEC].toFixed(2) + " mas/yr";
    $("#source-membership").textContent = sourceDescription(s, i);
    announce("Gaia DR3 " + s[ID] + ". " + sourceDescription(s, i));
  }
  schedule();
}
function update() {
  const f = field(),
    m = fit().metrics;
  estimated = new Set(fit().indices);
  $("#field-title").textContent = f.name;
  const other = comparisonGroup();
  changed = new Set(
    f.stars.flatMap((_, i) => (estimated.has(i) !== other.has(i) ? [i] : [])),
  );
  $("#fields").value = f.key;
  $("#field-meta").textContent =
    (state.changes
      ? number(changed.size) + " changes"
      : number(m.estimated) + " predicted members") +
    " · " +
    Math.round(1000 / f.plx) +
    " pc";
  $("#changes-note").hidden = !state.changes;
  $("#changes-note").textContent =
    (state.model === "motion"
      ? "Compared with Position."
      : "Compared with Position + motion.") +
    " Solid stars enter the selected group. Hollow stars leave it.";
  $$("[data-view]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.view === state.view)),
  );
  $("#score").textContent = m.f1.toFixed(3);
  $("#split").textContent =
    state.model === "xd"
      ? "Context field"
      : f.split === "tuning"
        ? "Tuning field"
        : "Held-out field";
  $("#recovered").textContent =
    number(m.recovered) + " / " + number(m.reference);
  $("#extra").textContent = number(m.extra);
  $("#missed").textContent = number(m.missed);
  $("#ambiguity").disabled = m.extra + m.missed === 0;
  $$("[data-model]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.model === state.model)),
  );
  $$("[data-plot]").forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.plot === state.plot)),
  );
  $("#context").checked = state.context;
  $("#context").disabled = state.changes;
  $("#vectors").checked = state.vectors;
  $("#vectors").disabled = state.view === "motion";
  $("#rings").checked = state.rings;
  $("#changes").checked = state.changes;
  $("#guides").setAttribute("aria-pressed", String(state.guides));
  selectSource(state.selected);
}
function chooseField(i) {
  state.field = i;
  state.selected = null;
  cameraHome();
  update();
  announce(
    field().name +
      " selected. " +
      fit().metrics.recovered +
      " members recovered.",
  );
}
function disagree() {
  const f = field();
  const candidates = f.stars
    .map((s, i) => ({ s, i }))
    .filter((p) => Boolean(p.s[REF]) !== estimated.has(p.i));
  // Prefer a visible disagreement near the cone centre. Repeated presses inspect other cases.
  const visible = new Set(
    projected
      .filter(
        (p) =>
          p.x > 30 &&
          p.y > 75 &&
          p.x < $("#sky").clientWidth - 50 &&
          p.y < $("#sky").clientHeight - 30,
      )
      .map((p) => p.i),
  );
  candidates.sort(
    (a, b) =>
      Number(visible.has(b.i)) - Number(visible.has(a.i)) ||
      Math.hypot(...a.s.slice(1, 4)) - Math.hypot(...b.s.slice(1, 4)),
  );
  if (candidates.length)
    selectSource(
      candidates[
        (candidates.findIndex((p) => p.i === state.selected) + 1) %
          candidates.length
      ].i,
    );
  setSheet(false);
}
const urls = {
  paper: "https://doi.org/10.1051/0004-6361/202450901",
  catalogue: "https://doi.org/10.26093/cds/vizier.36890018",
  gaia: "https://gea.esac.esa.int/archive/",
  license: "https://creativecommons.org/licenses/by-nc/3.0/igo/",
  by: "https://creativecommons.org/licenses/by/4.0/",
};
const link = (text, url) =>
  '<a target="_blank" rel="noreferrer" href="' + url + '">' + text + " ↗</a>";
const dialog = $("#dialog");
function showNotes(page) {
  const f = field(),
    m = fit().metrics,
    held = experiment.heldOut,
    s = experiment.selected;
  let title = "",
    body = "";
  if (page === "experiment") {
    title = "Does motion help?";
    body =
      "<p>Stars in an open cluster travel together. We tested whether proper motion helps a density-based model recover the published members of four nearby clusters.</p>" +
      "<table><thead><tr><th>Cluster</th><th>Split</th><th>Position F1</th><th>With motion</th></tr></thead><tbody>" +
      data.fields
        .map(
          (f) =>
            "<tr><td>" +
            f.name +
            "</td><td>" +
            f.split +
            "</td><td>" +
            experiment.fields[f.key].position.metrics.f1.toFixed(3) +
            "</td><td>" +
            experiment.fields[f.key].motion.metrics.f1.toFixed(3) +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table>" +
      "<p>Mean F1 across the two held-out fields rose from " +
      held.position.toFixed(3) +
      " to " +
      held.motion.toFixed(3) +
      ". IC 2602 has " +
      number(experiment.fields.ic2602.motion.metrics.extra) +
      " extra estimates. An unlisted source may be a field star or a member missing from the reference.</p>" +
      "<h3>How the groups were estimated</h3><p>DBSCAN finds dense sets in 3D Cartesian position. The second model adds two proper-motion components. Each field contributes its largest component. Scales were tuned on Praesepe and Blanco 1, then frozen for Pleiades and IC 2602. Spatial scales were " +
      s.position.pc +
      " and " +
      s.motion.pc +
      " pc respectively, with a " +
      s.motion.kms +
      " km/s equivalent motion scale and six samples per core neighbourhood.</p><p>Holding the spatial scale at " +
      s.position.pc +
      " pc and adding motion gives a held-out mean F1 of " +
      (
        data.fields
          .filter((f) => f.split === "held-out")
          .reduce(
            (total, f) => total + experiment.fixedScale.fields[f.key].f1,
            0,
          ) / 2
      ).toFixed(3) +
      ".</p>" +
      '<h3>A nearby field star</h3><p>Gaia DR3 65242412949567488 lies 1.70 pc from the Pleiades field origin. Its μα* is −52.37 mas/yr. The catalogued members have a median of +19.87 mas/yr. The spatial model includes this source and the motion model excludes it.</p><button class="text-btn" id="locate-example">Locate this star ↗</button>' +
      "<h3>What the comparison measures</h3><p>Agreement is conditional on a 2° cone, a parallax window of ±35% around each catalogue centre, G ≤ 18.5 mag, RUWE &lt; 1.4, at least ten visibility periods and parallax signal-to-noise ≥ 10. Only sources with measured colour and proper motion enter. The reference also used Gaia astrometry. Two held-out fields cannot establish general performance.</p><p>" +
      link("Published DR3 membership catalogue", urls.catalogue) +
      '</p><button class="text-btn" id="to-benchmark">Open the six-field uncertainty benchmark ↗</button>';
  } else if (page === "benchmark") {
    title = "Does uncertainty help?";
    body = benchmarkPanel();
  } else if (page === "metrics") {
    title = "Membership agreement";
    body =
      "<p>In " +
      f.name +
      ", the selected model groups " +
      number(m.estimated) +
      " sources. The published list contains " +
      number(m.reference) +
      " members in this filtered cone. The two sets share " +
      number(m.recovered) +
      " sources.</p><p>Precision is " +
      (100 * m.precision).toFixed(1) +
      "% of the estimated group. Recall is " +
      (100 * m.recall).toFixed(1) +
      "% of the reference. F1 is their harmonic mean, 2 × recovered / (estimated + reference).</p>" +
      (state.model === "xd"
        ? "<p>The probabilistic group includes stars whose target-component probability is at least 0.5. The mixture uses parallax and both proper motions with each star’s Gaia measurement covariance. This field provides context for the separate six-field benchmark.</p>"
        : "") +
      "<p>An extra estimate is absent from the reference list. A missed member appears only in the reference. Neither label establishes physical membership.</p>";
  } else if (page === "plot") {
    title = "Reading the plots";
    body =
      "<p>The colour–magnitude diagram plots BP − RP against absolute Gaia G magnitude. Brighter stars are higher. Absolute magnitude uses inverse-parallax distance and observed photometry without extinction correction.</p><p>The proper-motion diagram shows μα* = μα cos δ and μδ in milliarcseconds per year. Each axis initially fits the central 96% with rounded tick limits. The chart reports any off-scale sources and includes the selected source.</p><p>In both plots the light-blue points belong to the estimated group. Hollow rings mark members in the published DR3 list. Select a point to inspect it in both views.</p><h3>Reading the sky</h3><p>The 3D view opens on the estimated members. Motion vectors show each star’s tangential displacement over 20,000 years at its measured distance, ignoring radial velocity. The proper-motion view puts μα* on the horizontal axis and μδ on the vertical axis, both in mas/yr, centred on the motion group median. The transition links the same star in each view.</p><h3>Orbiting the field</h3><p>The guide rings lie in the plane spanned by local east and the line of sight. Their radii are in parsecs. Zoom preserves glyph sizes. Use the arrow keys to orbit, + and − to zoom, Home to reset and Enter to inspect a star.</p><p>Distance is 1000 / parallax in mas. The displayed uncertainty is a first-order propagation of formal parallax error. Systematic offsets, binaries and correlated errors can stretch the cloud along the line of sight.</p>";
  } else {
    title = "Data & credits";
    body =
      "<p>Observations from ESA’s Gaia mission, processed by the Gaia Data Processing and Analysis Consortium (DPAC). Funding for DPAC has been provided by national institutions participating in the Gaia Multilateral Agreement.</p><p>" +
      link("ESA Gaia Archive", urls.gaia) +
      " · " +
      link("Gaia data terms", urls.license) +
      "</p><p>Published membership flags and field centres derive from Alfonso et al. (2024), A&amp;A 689, A18, distributed through CDS VizieR. Every association was checked at epoch J2016.0 using sky position, proper motion and parallax. In two fields, 526 published IDs matched the binary64-rounded form of a primary Gaia ID. Each repair is logged. The cache keeps the exact primary IDs as strings. This educational release uses DR3 throughout.</p><p>" +
      link("Research paper", urls.paper) +
      " · " +
      link("VizieR tables", urls.catalogue) +
      " · " +
      link("Article licence", urls.by) +
      "</p><p>The six-field benchmark also uses membership flags derived from " +
      link(
        "Hunt &amp; Reffert (2024), CDS/VizieR",
        "https://doi.org/10.26093/cds/vizier.36860042",
      ) +
      ". Its probabilistic model follows " +
      link("Bovy, Hogg &amp; Roweis", "https://arxiv.org/abs/0905.2979") +
      ".</p><p>Original rendering from the measured stars. DM Sans and IBM Plex Mono use the SIL Open Font License.</p>";
  }
  $("#dialog-body").innerHTML =
    '<h2 id="dialog-title">' + title + "</h2>" + body;
  if (page === "experiment")
    $("#locate-example").onclick = () => {
      dialog.close();
      state.model = "position";
      state.plot = "pm";
      setSheet(false);
      state.changes = false;
      changeView("space");
      chooseField(0);
      const i = field().stars.findIndex((s) => s[ID] === "65242412949567488");
      selectSource(i);
      $("#sky").focus({ preventScroll: true });
      $("#sky").scrollIntoView({ block: "nearest" });
    };
  if (page === "experiment")
    $("#to-benchmark").onclick = () => showNotes("benchmark");
  if (page === "benchmark") {
    $("#reference-choice").onchange = renderBenchmark;
    renderBenchmark();
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function setSheet(open) {
  $("#measurements").hidden = !open;
  $("#inspect").setAttribute("aria-expanded", String(open));
  if (open) $("#dismiss").focus({ preventScroll: true });
  else $("#inspect").focus({ preventScroll: true });
  schedule();
}
function start() {
  $("#fields").replaceChildren(
    ...data.fields.map((f) => new Option(f.name, f.key)),
  );
  $("#fields").onchange = (e) =>
    chooseField(data.fields.findIndex((f) => f.key === e.target.value));
  $("#inspect").onclick = () => setSheet($("#measurements").hidden);
  $("#dismiss").onclick = () => setSheet(false);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !dialog.open && !$("#measurements").hidden) {
      setSheet(false);
      e.preventDefault();
    }
  });
  $$("[data-view]").forEach(
    (b) => (b.onclick = () => changeView(b.dataset.view)),
  );
  $$("[data-model]").forEach((b) =>
    b.addEventListener("click", () => {
      state.model = b.dataset.model;
      update();
      announce(b.textContent + " model, F1 " + fit().metrics.f1.toFixed(3));
    }),
  );
  $$("[data-plot]").forEach((b) =>
    b.addEventListener("click", () => {
      state.plot = b.dataset.plot;
      update();
    }),
  );
  $("#zoom-in").onclick = () => zoom(1.25);
  $("#zoom-out").onclick = () => zoom(0.8);
  $("#reset").onclick = cameraHome;
  $("#guides").onclick = () => {
    state.guides = !state.guides;
    update();
  };
  for (const key of ["rings", "context", "changes", "vectors"])
    $("#" + key).onchange = (e) => {
      state[key] = e.target.checked;
      state.selected = null;
      update();
    };
  $("#clear").onclick = () => {
    selectSource(null);
    $("#sky").focus({ preventScroll: true });
  };
  $("#ambiguity").onclick = disagree;
  $("#benchmark-link").onclick = () => showNotes("benchmark");
  $("#notes").onclick = () => showNotes("experiment");

  $("#credits").onclick = () => showNotes("credits");
  $("#metric-info").onclick = () => showNotes("metrics");
  $("#plot-info").onclick = () => showNotes("plot");
  $("#close").onclick = () => dialog.close();
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        dialog.close();
    }
  });
  const resize = () => {
    schedule();
  };
  const observer = new ResizeObserver(resize);
  observer.observe($("#sky"));
  observer.observe($("#plot"));
  observer.observe($("#fields"));
  attachSky();
  attachPlot();
  update();
  document.fonts.ready.then(resize);
}
start();
