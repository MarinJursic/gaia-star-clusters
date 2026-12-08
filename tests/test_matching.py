"""Synthetic ID-precision regression fixtures, exclusively for the reference join."""
import unittest
from analysis.acquire import match_reference


class Matching(unittest.TestCase):
    def setUp(self):
        self.row = dict(source_id='5251884880006566400', ra='10', dec='-20', pmra='1', pmdec='2', parallax='6')
        self.published = [str(int(float(self.row['source_id']))), '10', '-20', '1', '2', '6']

    def test_rounding_requires_independent_astrometry(self):
        members, repairs = match_reference([self.row], [self.published])
        self.assertEqual(members, {self.row['source_id']})
        self.assertEqual(len(repairs), 1)
        for index in (1, 2, 3, 4, 5):
            wrong = self.published.copy()
            wrong[index] = str(float(wrong[index])+0.1)
            self.assertEqual(match_reference([self.row], [wrong]), (set(), []))

    def test_exact_id_still_needs_consistency(self):
        wrong = self.published.copy()
        wrong[0], wrong[1] = self.row['source_id'], '11'
        self.assertEqual(match_reference([self.row], [wrong]), (set(), []))

    def test_rejects_nonunique_pair(self):
        with self.assertRaises(ValueError):
            match_reference([self.row], [self.published, self.published])
        with self.assertRaises(ValueError):
            match_reference([self.row, self.row], [self.published])
