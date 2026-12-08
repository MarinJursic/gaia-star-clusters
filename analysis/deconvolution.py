"""Full-rank extreme-deconvolution EM for star-specific observation noise.

The measurement projection is identity for the three observed coordinates.
No catalogue membership or field name enters this module.
"""

import numpy as np
from scipy.special import logsumexp
from sklearn.cluster import KMeans


def positive(matrix, floor=1e-6):
    values, vectors = np.linalg.eigh((matrix + matrix.T) / 2)
    return (vectors * np.maximum(values, floor)) @ vectors.T


def expectation(y, noise, weights, means, covs):
    """Return observed-data log likelihoods and conditional latent moments."""
    n, dim = y.shape
    log_joint = np.empty((n, len(means)))
    centres = np.empty((n, len(means), dim))
    uncertainty = np.empty((n, len(means), dim, dim))
    for k, (weight, mu, cov) in enumerate(zip(weights, means, covs)):
        total = cov + noise
        residual = y - mu
        chol = np.linalg.cholesky(total)
        whitened = np.linalg.solve(chol, residual[..., None])[..., 0]
        logdet = 2 * np.log(np.diagonal(chol, axis1=1, axis2=2)).sum(axis=1)
        log_joint[:, k] = np.log(weight) - 0.5 * (
            dim * np.log(2 * np.pi) + logdet + (whitened**2).sum(axis=1)
        )
        gain = np.linalg.solve(total, np.broadcast_to(cov, total.shape)).transpose(
            0, 2, 1
        )
        centres[:, k] = mu + (gain @ residual[..., None])[..., 0]
        uncertainty[:, k] = cov - gain @ cov
    marginal = logsumexp(log_joint, axis=1)
    return marginal.sum(), np.exp(log_joint - marginal[:, None]), centres, uncertainty


def em(y, noise, weights, means, covs, max_steps=250, tol=1e-6):
    history = []
    for step in range(max_steps + 1):
        likelihood, resp, centres, uncertainty = expectation(
            y, noise, weights, means, covs
        )
        history.append(float(likelihood))
        if step:
            gain = (history[-1] - history[-2]) / len(y)
            if gain < -1e-7:
                raise ArithmeticError(
                    "Observed log likelihood decreased beyond numerical tolerance"
                )
            if gain < tol:
                break
        if step == max_steps:
            break
        mass = resp.sum(axis=0)
        if np.min(mass) <= 1e-8:
            raise ArithmeticError("Empty mixture component")
        weights = mass / len(y)
        means = np.einsum("nk,nkd->kd", resp, centres) / mass[:, None]
        delta = centres - means
        covs = np.array(
            [
                positive(
                    (
                        np.einsum("n,ni,nj->ij", resp[:, k], delta[:, k], delta[:, k])
                        + np.einsum("n,nij->ij", resp[:, k], uncertainty[:, k])
                    )
                    / mass[k]
                )
                for k in range(len(mass))
            ]
        )
    return dict(
        weights=weights,
        means=means,
        covs=covs,
        responsibilities=resp,
        history=history,
        converged=len(history) > 1 and (history[-1] - history[-2]) / len(y) < tol,
    )


def membership(observations, measurement_covariance, anchor, use_errors):
    n = len(observations)
    if len(anchor) < 2 or n - len(anchor) < 4:
        return np.zeros(n), dict(status="no valid anchor", anchorSize=len(anchor))
    origin = np.median(observations, axis=0)
    scale = np.maximum(
        np.ptp(np.percentile(observations, [25, 75], axis=0), axis=0), 1e-4
    )
    y = (observations - origin) / scale
    noise = (
        measurement_covariance / (scale[:, None] * scale[None, :])
        if use_errors
        else np.zeros_like(measurement_covariance)
    )
    labels = np.zeros(n, dtype=int)
    outside = np.ones(n, dtype=bool)
    outside[anchor] = False
    labels[outside] = 1 + KMeans(
        n_clusters=2, n_init=10, random_state=2026
    ).fit_predict(y[outside])
    weights = np.bincount(labels, minlength=3) / n
    means = np.array([y[labels == k].mean(axis=0) for k in range(3)])
    covs = np.array(
        [
            positive((y[labels == k] - mu).T @ (y[labels == k] - mu) / sum(labels == k))
            for k, mu in enumerate(means)
        ]
    )
    fit = em(y, noise, weights, means, covs)
    k = int(np.argmax(fit["responsibilities"][anchor].mean(axis=0)))
    details = dict(
        status="converged" if fit["converged"] else "iteration limit",
        iterations=len(fit["history"]) - 1,
        logLikelihood=fit["history"],
        targetComponent=k,
        anchorSize=len(anchor),
        weights=fit["weights"].tolist(),
        means=(fit["means"] * scale + origin).tolist(),
        covariances=(fit["covs"] * (scale[:, None] * scale[None, :])).tolist(),
    )
    return fit["responsibilities"][:, k], details
