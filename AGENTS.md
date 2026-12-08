# Working on Star Cluster Explorer

- Run `npm start` with Node 22+ and open the printed loopback address. `npm run build` makes the offline HTML in `outputs/`.
- Rebuild results with `.venv/bin/python analysis/experiment.py` after installing `analysis/requirements.txt`. Use `python3 analysis/acquire.py` only to refresh the upstream cone data. Run the experiment and rebuild the HTML after changing the cache.
- Keep primary Gaia DR3 IDs as strings. Validate reference associations with the same-epoch coordinate, motion and parallax checks. Keep training and held-out fields separate. Regenerate screenshots and the report when results change.
- Use the existing dark sky, pale-blue estimated group, neutral field points and optional rings for catalogue membership. Generate stellar marks from the cache. Preserve physical units, stable point size, keyboard controls and reduced motion.
- Verify with `npm ci`, `npm test`, `python3 -m unittest discover -s tests -p 'test_*.py'` and `npm run test:browser -- --capture`. Keep downloads, temporary assets, credentials and machine-specific paths outside Git. Keep this repository independent of other projects.

Reproduce the v2 experiment with `python analysis/benchmark.py`, then `python analysis/verify_release.py`. Refresh the ten covariance cones with `python analysis/acquire_benchmark.py`. Preserve the frozen protocol and version any subsequent benchmark changes. Rebuild the research figure with `python analysis/plot_benchmark.py` using the plotting requirements.
