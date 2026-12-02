"""Strategy search: generate candidates, shortlist deterministically,
then rank the shortlist by Monte Carlo.

Two-stage design keeps this fast and honest: the deterministic stage is an
exact search over the simplified model; the Monte Carlo stage scores the
finalists across thousands of shared random futures (safety cars, noise,
degradation uncertainty), like a real pit wall ranking plans by probability,
not by one guessed future.
"""
from __future__ import annotations

from itertools import permutations

import numpy as np

from .models import CircuitSpec, Strategy, StrategyResult
from .simulator import expected_traffic_cost, make_context, simulate_strategy, traffic_risk
from .tyre_model import deterministic_total_time

COMPOUND_ORDERS_1_STOP = [("S", "M"), ("S", "H"), ("M", "S"), ("M", "H"), ("H", "S"), ("H", "M")]
COMPOUND_ORDERS_2_STOP = [
    ("S", "M", "H"), ("S", "M", "M"), ("M", "S", "M"), ("M", "S", "H"),
    ("M", "H", "S"), ("S", "H", "M"), ("M", "M", "H"), ("H", "M", "S"),
]


def generate_candidates(circuit: CircuitSpec, start_compound: str | None = None) -> list[Strategy]:
    laps = circuit.laps
    out: list[Strategy] = []

    def ok(order: tuple[str, ...]) -> bool:
        return start_compound is None or order[0] == start_compound

    def legal(s: Strategy) -> bool:
        if not s.is_legal(laps):
            return False
        if circuit.max_stint_laps is not None and any(
            length > circuit.max_stint_laps for _, length in s.stints
        ):
            return False
        return True

    for order in COMPOUND_ORDERS_1_STOP:
        if not ok(order):
            continue
        for stop in range(10, laps - 8, 2):
            s = Strategy([(order[0], stop), (order[1], laps - stop)])
            if legal(s):
                out.append(s)
    for order in COMPOUND_ORDERS_2_STOP:
        if not ok(order):
            continue
        for s1 in range(8, laps - 20, 4):
            for s2 in range(s1 + 8, laps - 7, 4):
                s = Strategy([(order[0], s1), (order[1], s2 - s1), (order[2], laps - s2)])
                if legal(s):
                    out.append(s)
    return out


def recommend(
    circuit: CircuitSpec,
    pace_offset: float = 0.0,
    start_compound: str | None = None,
    n_sims: int = 2000,
    seed: int = 42,
    shortlist_size: int = 6,
) -> list[StrategyResult]:
    candidates = generate_candidates(circuit, start_compound)
    scored = [
        StrategyResult(
            s,
            deterministic_total_time(s, circuit, pace_offset)
            + expected_traffic_cost(s, circuit),
        )
        for s in candidates
    ]
    scored.sort(key=lambda r: r.deterministic_time)
    # Keep the finalist set diverse: always include the best 1-stop and the
    # best 2-stop, so the Monte Carlo stage compares strategy families,
    # not just minor variants of one family.
    finalists = scored[: max(2, shortlist_size - 2)]
    for stops in (1, 2):
        if not any(r.strategy.stops == stops for r in finalists):
            best_of_family = next((r for r in scored if r.strategy.stops == stops), None)
            if best_of_family is not None:
                finalists.append(best_of_family)
    for r in scored:
        if len(finalists) >= shortlist_size:
            break
        if r not in finalists:
            finalists.append(r)

    ctx = make_context(circuit, n_sims=n_sims, seed=seed, focal_pace_offset=pace_offset)
    for r in finalists:
        sim = simulate_strategy(r.strategy, circuit, pace_offset, ctx)
        totals, positions = sim["totals"], sim["positions"]
        r.mean_time = float(totals.mean())
        r.p90_time = float(np.percentile(totals, 90))
        r.mean_position = float(positions.mean())
        r.win_prob = float((positions == 1).mean())
        r.podium_prob = float((positions <= 3).mean())
        r.points_prob = float((positions <= 10).mean())
        r.traffic_risk = traffic_risk(r.strategy, circuit)

    # Rank by expected finishing position, then by mean time.
    finalists.sort(key=lambda r: (r.mean_position, r.mean_time))
    return finalists


def pit_window(
    circuit: CircuitSpec,
    pace_offset: float,
    compound_pair: tuple[str, str],
    tolerance: float = 1.0,
) -> tuple[int, int, int]:
    """For a 1-stop pair, the range of stop laps within `tolerance` seconds
    of the best stop lap. Returns (best_lap, window_start, window_end)."""
    laps = circuit.laps
    times = {}
    for stop in range(8, laps - 6):
        s = Strategy([(compound_pair[0], stop), (compound_pair[1], laps - stop)])
        if s.is_legal(laps):
            times[stop] = deterministic_total_time(s, circuit, pace_offset)
    best_lap = min(times, key=times.get)
    good = [lap for lap, t in times.items() if t <= times[best_lap] + tolerance]
    return best_lap, min(good), max(good)
