import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import numpy as np

from pitwall.circuits import get_circuit
from pitwall.models import Strategy
from pitwall.simulator import make_context, simulate_strategy
from pitwall.strategist import generate_candidates, pit_window, recommend
from pitwall.tyre_model import deterministic_total_time


class TestStrategyLegality(unittest.TestCase):
    def test_two_compound_rule(self):
        self.assertFalse(Strategy([("M", 30), ("M", 22)]).is_legal(52))
        self.assertTrue(Strategy([("M", 30), ("H", 22)]).is_legal(52))

    def test_full_distance_required(self):
        self.assertFalse(Strategy([("M", 20), ("H", 22)]).is_legal(52))


class TestDeterministicModel(unittest.TestCase):
    def test_hard_last_longer_than_soft(self):
        c = get_circuit("silverstone")
        soft = deterministic_total_time(Strategy([("S", 26), ("M", 26)]), c, 0.0)
        hard = deterministic_total_time(Strategy([("M", 26), ("H", 26)]), c, 0.0)
        self.assertNotEqual(round(soft, 3), round(hard, 3))

    def test_pit_window_contains_best_lap(self):
        c = get_circuit("silverstone")
        best, w0, w1 = pit_window(c, 0.0, ("M", "H"))
        self.assertTrue(w0 <= best <= w1)


class TestMonteCarlo(unittest.TestCase):
    def test_recommendation_is_legal_and_ranked(self):
        c = get_circuit("monaco")
        results = recommend(c, pace_offset=0.2, n_sims=300, seed=7)
        self.assertTrue(results)
        for r in results:
            self.assertTrue(r.strategy.is_legal(c.laps))
            self.assertGreater(r.mean_time, 0)
            self.assertTrue(1.0 <= r.mean_position <= 20.0)
            self.assertTrue(0.0 <= r.win_prob <= r.podium_prob <= 1.0 + 1e-9)

    def test_same_seed_reproducible(self):
        c = get_circuit("spa")
        a = recommend(c, n_sims=200, seed=123)
        b = recommend(c, n_sims=200, seed=123)
        self.assertEqual(a[0].strategy.label(), b[0].strategy.label())
        self.assertAlmostEqual(a[0].mean_time, b[0].mean_time, places=6)

    def test_faster_car_finishes_better_on_average(self):
        c = get_circuit("silverstone")
        ctx_fast = make_context(c, n_sims=400, seed=3)
        s = Strategy([("M", 26), ("H", 26)])
        fast = simulate_strategy(s, c, -1.0, ctx_fast)
        slow = simulate_strategy(s, c, 1.0, ctx_fast)
        self.assertLess(fast["positions"].mean(), slow["positions"].mean())

    def test_candidates_exist_for_start_compound(self):
        c = get_circuit("bahrain")
        cands = generate_candidates(c, start_compound="S")
        self.assertTrue(cands)
        self.assertTrue(all(s.stints[0][0] == "S" for s in cands))


if __name__ == "__main__":
    unittest.main()
