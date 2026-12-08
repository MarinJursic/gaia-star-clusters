# Estimating cluster membership with uncertain astrometry

Gaia reports both a measured position in astrometric feature space and an error ellipsoid for each star. A noisy observation can sit far from a cluster mean even when its latent motion is typical. This experiment fits a distribution for latent stellar astrometry and compares its classifications with the identical mixture fit assuming exact observations. We implemented the identity-projection case of [Bovy, Hogg & Roweis, *Extreme deconvolution*](https://arxiv.org/abs/0905.2979).

## Observations

For star $i$, the vector $y_i=(\varpi,\mu_{\alpha *},\mu_\delta)$ has units of mas, mas/yr and mas/yr. $S_i$ is its symmetric $3\times3$ covariance, assembled from formal errors and published correlations as $S_{i,ab}=\rho_{i,ab}\sigma_{i,a}\sigma_{i,b}$. Each covariance must be positive definite. The cached upper triangle follows the manifest's column order. The position and motion DBSCAN baselines use tangent-frame Cartesian positions, but the mixture fits the observed parallax directly. It avoids transforming a Gaussian parallax error into a Gaussian distance error. [Gaia DR3 column definitions](https://gea.esac.esa.int/archive/documentation/GDR3/Gaia_archive/chap_datamodel/sec_dm_main_source_catalogue/ssec_dm_gaia_source.html)

Within each field we subtract the feature medians and divide by their interquartile ranges, floored at $10^{-4}$ in each native unit. We transform both dimensions of every covariance by those same scale factors. Log likelihood histories use these standardized coordinates. The released component means and covariances are transformed back to native units.

## Likelihood and conditional moments

With latent astrometry $x_i$, mixture weights $\pi_k$, means $m_k$ and intrinsic covariances $V_k$, the generative assumptions are

$$
z_i\sim\mathrm{Categorical}(\pi), \qquad
x_i\mid z_i=k\sim\mathcal N(m_k,V_k), \qquad
y_i\mid x_i\sim\mathcal N(x_i,S_i).
$$

Integrating out $x_i$ gives the observed covariance $T_{ik}=V_k+S_i$. The objective and component responsibilities are

$$
\ell=\sum_i\log\sum_k\pi_k\mathcal N(y_i;m_k,T_{ik}),
\qquad
r_{ik}=\frac{\pi_k\mathcal N(y_i;m_k,T_{ik})}
{\sum_j\pi_j\mathcal N(y_i;m_j,T_{ij})}.
$$

Conditional on component $k$, the posterior mean and covariance of the latent coordinates are

$$
b_{ik}=m_k+V_k T_{ik}^{-1}(y_i-m_k),\qquad
B_{ik}=V_k-V_k T_{ik}^{-1} V_k.
$$

These follow by conditioning a joint Gaussian with cross-covariance $V_k$. The M-step uses both terms in the law of total covariance. With $N_k=\sum_i r_{ik}$,

$$
\pi'_k=N_k/n,\qquad m'_k=N_k^{-1}\sum_i r_{ik}b_{ik},
$$

$$
V'_k=N_k^{-1}\sum_i r_{ik}\left[B_{ik}+
(b_{ik}-m'_k)(b_{ik}-m'_k)^\top\right].
$$

When $S_i=0$, $b_{ik}=y_i$ and $B_{ik}=0$. This recovers ordinary Gaussian-mixture EM and supplies both the matched control and an analytic test. Cholesky solves evaluate the quadratic form, a log-sum-exp normalizes responsibilities and a symmetric eigendecomposition floors intrinsic eigenvalues at $10^{-6}$ in standardized units. We stop when log likelihood increases by less than $10^{-6}$ per star or after 250 updates. A decrease beyond $10^{-7}$ per star raises an error. Initializations, iteration counts and complete likelihood traces are auditable. [Implementation](../analysis/deconvolution.py) · [Diagnostics](../data/benchmark/diagnostics.json)

## Choosing a target without evaluation labels

Both mixtures have three full-covariance components. The largest component of the frozen motion DBSCAN seeds the cluster. Deterministic two-centre k-means splits the remaining field stars (seed 2026, ten starts). Both fits share the initial mixture parameters. After EM the target component has the highest mean responsibility among the seed stars. Its responsibility is the reported model probability. Each fit treats probability ≥0.5 as membership. A missing anchor produces an empty estimated group. Initialization can select a dense background structure, particularly in sparse samples. Gaussian components can also absorb extended tails or split a non-Gaussian cluster. The estimator never reads reference memberships.

## Evaluation and error interpretation

The [frozen six-field protocol](protocol.md) was committed before acquiring and scoring the evaluation fields. The four original viewer fields are context for this extension. Unsupervised fitting uses each new cone's observations. The protocol tests whether the procedure transfers to other targeted fields. It assumes known cluster centres and approximate parallaxes, and does not search blindly for new clusters.

Alfonso et al. supply the primary labels. A second scoring pass uses Hunt & Reffert's DR3 memberships with published probability ≥0.5. We validate Hunt & Reffert rows by exact DR3 ID and epoch-2016 position (separation <0.1 arcsec). Repeated primary assertions count once per verified source. Both catalogues use Gaia astrometry, so physical membership and independent follow-up remain open. [Alfonso catalogue](https://doi.org/10.26093/cds/vizier.36890018) · [Hunt & Reffert catalogue](https://doi.org/10.26093/cds/vizier.36860042)

The primary endpoint is the average across fields of $F1_{\rm full}-F1_{\rm zero}$, with equal weight per field. Recovered means present in both lists, extra means predicted only and missed means listed only. We report the exact empirical field-bootstrap percentile interval over all $6^6$ ordered resamples and the two-sided paired sign-flip tail fraction over all $2^6$ assignments. These describe sensitivity to the selected fields. Sign flips assume exchangeability of signs under the null. The convenience sample and small field count limit population inference.

Brier score is the mean squared probability error. Log loss uses natural logs and clips probabilities to $[10^{-12},1-10^{-12}]$ for scoring. Average precision summarizes the precision–recall ranking. All three are computed per field before averaging. The reliability figure pools stars into ten equal-width probability bins and plots bin mean probability against the observed catalogue fraction. Sparse middle bins can move substantially with a few stars. Machine-readable bins include counts, summed probabilities and positive labels.

## Limits of the error model

The mixture assumes Gaussian, correctly estimated per-star measurement errors and treats different stars as independent. It ignores correlated spatial calibration systematics, parallax zero-point corrections, binary orbital motion and perspective gradients across a field. In the 3D viewer, distances use inverse parallax and first-order uncertainty after the signal-to-noise cut. The proper-motion axes are local equatorial components. A 2° cone, parallax preselection, quality cuts, magnitude limit and the deterministic cap all affect the field fraction and fitted mixture weights. Membership probabilities are conditional on this selection. The benchmark cannot measure completeness for the full physical cluster.
