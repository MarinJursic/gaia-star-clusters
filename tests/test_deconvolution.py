"""Analytic and synthetic correctness tests, separate from the observed data."""

import sys
import unittest
from pathlib import Path
import numpy as np
from scipy.stats import multivariate_normal

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
from deconvolution import expectation, em
from benchmark import evaluate, paired


class ConditionalGaussian(unittest.TestCase):
    def setUp(self):
        self.x = np.array([[0.7, -1.2], [1.3, 1.9]])
        self.mu = np.array([[0.3, -0.5]])
        self.v = np.array([[[1.5, 0.2], [0.2, 0.8]]])

    def test_exact_observations(self):
        ll, r, b, c = expectation(self.x, np.zeros((2, 2, 2)), [1], self.mu, self.v)
        np.testing.assert_allclose(b[:, 0], self.x)
        np.testing.assert_allclose(c, 0, atol=1e-14)
        np.testing.assert_allclose(r, 1)
        self.assertAlmostEqual(
            ll, multivariate_normal.logpdf(self.x, self.mu[0], self.v[0]).sum()
        )

    def test_correlated_gaussian_conditioning(self):
        errors = np.array([[[0.4, -0.1], [-0.1, 0.2]], [[0.12, 0.02], [0.02, 0.5]]])
        _, _, b, c = expectation(self.x, errors, [1], self.mu, self.v)
        # Independent precision-form posterior avoids the code path used in the estimator.
        for i, s in enumerate(errors):
            post = np.linalg.inv(np.linalg.inv(self.v[0]) + np.linalg.inv(s))
            location = post @ (
                np.linalg.solve(self.v[0], self.mu[0]) + np.linalg.solve(s, self.x[i])
            )
            np.testing.assert_allclose(b[i, 0], location)
            np.testing.assert_allclose(c[i, 0], post)

    def test_recover_intrinsic_variance(self):
        rng = np.random.default_rng(42)
        n = 6000
        sigma = rng.uniform(0.3, 2.1, n)
        observed = rng.normal(2, 0.65, n) + rng.normal(0, sigma)
        fit = em(
            observed[:, None],
            (sigma**2)[:, None, None],
            np.array([1.0]),
            np.array([[0.0]]),
            np.array([[[2.0]]]),
        )
        self.assertLess(abs(fit["means"][0, 0] - 2), 0.05)
        self.assertLess(abs(fit["covs"][0, 0, 0] - 0.65**2), 0.06)
        self.assertGreater(observed.var(), 1.7)
        self.assertTrue(fit["converged"])
        self.assertTrue(np.all(np.diff(fit["history"]) >= -1e-7))

    def test_scoring_and_null(self):
        s = evaluate([1, 0, 1, 0], np.array([1, 0.5, 0.49, 0]))
        self.assertEqual((s["recovered"], s["missed"], s["extra"]), (1, 1, 1))
        self.assertEqual(sum(r["n"] for r in s["reliability"]), 4)
        self.assertEqual(s["reliability"][-1]["positives"], 1)
        self.assertEqual(paired([0, 0])["signFlipP"], 1)
        self.assertEqual(paired([1, 1, 1])["signFlipP"], 0.25)
