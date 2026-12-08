function benchmarkPanel() {
  return `<p>Six new cluster fields test whether Gaia’s measurement errors help a Gaussian mixture recover published members. Both mixtures start from the same spatial and motion group.</p>
    <label class="benchmark-label" for="reference-choice">Membership reference</label>
    <select id="reference-choice"><option value="alfonso">Alfonso et al. (2024)</option><option value="huntReffert">Hunt &amp; Reffert (2024), probability ≥ 0.5</option></select>
    <div id="benchmark-detail" aria-live="polite"></div>`;
}
function renderBenchmark() {
  const ref = $("#reference-choice").value;
  const stats = benchmark.paired[ref],
    macro = benchmark.macro[ref];
  const fields = Object.values(benchmark.fields).filter(
    (f) => f.split === "evaluation",
  );
  const signed = (n) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(4);
  const rows = fields
    .map((f) => {
      const m = f.scores[ref];
      return `<tr><th scope="row">${f.name}</th><td>${number(f.n)}</td><td>${m.gaussian.f1.toFixed(3)}</td><td>${m.xd.f1.toFixed(3)}</td><td>${signed(m.xd.f1 - m.gaussian.f1)}</td></tr>`;
    })
    .join("");
  $("#benchmark-detail").innerHTML =
    `<div class="benchmark-outcome"><strong>${signed(stats.mean)}</strong><span>mean change in F1<br>with measurement covariance</span></div>
    <table><caption>Catalogue agreement by field</caption><thead><tr><th>Cluster</th><th>Stars</th><th>Zero error</th><th>Full error</th><th>Δ F1</th></tr></thead><tbody>${rows}</tbody></table>
    <p>Field-bootstrap 95% interval [${signed(stats.bootstrap95[0])}, ${signed(stats.bootstrap95[1])}]. The paired sign-flip test gives p = ${stats.signFlipP.toFixed(3)} across 64 sign assignments.</p>
    <h3>Probability quality</h3><p>Mean Brier score changes from ${macro.gaussian.brier.toFixed(4)} to ${macro.xd.brier.toFixed(4)}. Lower values mean predicted probabilities were closer to the reference labels. Both catalogues use Gaia astrometry.</p>`;
}
