"""Unit tests for scripts/five_race_scoreboard.py helpers.

Synthetic data only; no network, no simulation runs.
"""
import importlib.util
import sys
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

spec = importlib.util.spec_from_file_location(
    "five_race_scoreboard", ROOT / "scripts" / "five_race_scoreboard.py")
sb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sb)

from pitwall.live_loop import RaceData, build_yas_marina_config  # noqa: E402


def _race(lap_rows):
    return RaceData(
        session_key=0,
        laps=pd.DataFrame(lap_rows),
        stints=pd.DataFrame(), pit=pd.DataFrame(),
        intervals=pd.DataFrame(), race_control=pd.DataFrame(),
        position=pd.DataFrame(),
        drivers={1: {"name": "A", "team": "", "short": "AAA"},
                 2: {"name": "B", "team": "", "short": "BBB"}},
        n_laps=3,
    )


class TestScoreboardHelpers(unittest.TestCase):
    def test_checkpoints_uniform_rule(self):
        self.assertEqual(sb.checkpoints_for(58),
                         [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55])
        self.assertEqual(sb.checkpoints_for(50),
                         [5, 10, 15, 20, 25, 30, 35, 40, 45])
        self.assertEqual(sb.checkpoints_for(57),
                         [5, 10, 15, 20, 25, 30, 35, 40, 45, 50])

    def test_abu_dhabi_config_matches_yas_marina(self):
        a = sb.build_circuit_config("yas_marina")
        b = build_yas_marina_config()
        self.assertEqual((a.n_laps, a.t_base, a.pit_loss_green, a.kappa),
                         (b.n_laps, b.t_base, b.pit_loss_green, b.kappa))
        for field in ("delta_comp", "beta1", "beta2", "a_ref"):
            np.testing.assert_array_equal(getattr(a, field),
                                          getattr(b, field))

    def test_repair_missing_row_and_nan(self):
        # Driver 1: lap 2 row missing. Driver 2: lap 1 NaN duration.
        rows = [
            {"driver_number": 1, "lap_number": 1, "lap_duration": 90.0,
             "date_start": "2026-01-01T00:00:00+00:00",
             "is_pit_out_lap": False},
            {"driver_number": 1, "lap_number": 3, "lap_duration": 91.0,
             "date_start": "2026-01-01T00:03:01+00:00",
             "is_pit_out_lap": False},
            {"driver_number": 2, "lap_number": 1,
             "lap_duration": np.nan, "date_start": None,
             "is_pit_out_lap": False},
            {"driver_number": 2, "lap_number": 2, "lap_duration": 92.0,
             "date_start": "2026-01-01T00:01:35+00:00",
             "is_pit_out_lap": False},
            {"driver_number": 2, "lap_number": 3,
             "lap_duration": np.nan,
             "date_start": "2026-01-01T00:03:07+00:00",
             "is_pit_out_lap": False},
        ]
        data = _race(rows)
        audit = sb.repair_laps(data)
        laps = data.laps
        d1 = laps[laps.driver_number == 1].sort_values("lap_number")
        # lap2 = (00:03:01 - 00:00:00) - 90 = 91 s
        self.assertEqual(d1.lap_number.tolist(), [1, 2, 3])
        self.assertAlmostEqual(
            float(d1[d1.lap_number == 2].lap_duration.iloc[0]), 91.0)
        d2 = laps[laps.driver_number == 2].sort_values("lap_number")
        # lap1 = lap2 start - race start = 95 s; final NaN row dropped
        self.assertEqual(d2.lap_number.tolist(), [1, 2])
        self.assertAlmostEqual(
            float(d2[d2.lap_number == 1].lap_duration.iloc[0]), 95.0)
        self.assertEqual(len(audit), 3)


if __name__ == "__main__":
    unittest.main()
