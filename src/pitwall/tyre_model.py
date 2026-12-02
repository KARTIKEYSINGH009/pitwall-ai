"""Tyre and lap-time trajectory model.

For one car following one strategy, produce the deterministic lap-time
trajectory (seconds per lap). The stochastic layer lives in simulator.py;
this layer is pure and unit-tested.

Lap time on a given lap =
    circuit base lap
  + driver pace offset            (constant skill/car delta vs reference)
  + compound offset               (soft faster, hard slower at age 0)
  + degradation                   (deg_rate * age, plus cliff beyond cliff_age)
  + warm-up penalty               (first lap on a fresh set only)
  + fuel effect                   (car gets faster as fuel burns off:
                                   + fuel_effect_per_lap * laps_remaining)
"""
from __future__ import annotations

import numpy as np

from .models import COMPOUNDS, CircuitSpec, Strategy

FUEL_EFFECT_PER_LAP = 0.055  # seconds per lap of fuel load remaining (approx.)


def stint_lap_times(
    compound: str,
    length: int,
    base_lap: float,
    pace_offset: float,
    laps_remaining_at_stint_start: int,
    deg_factor: float = 1.0,
) -> np.ndarray:
    spec = COMPOUNDS[compound]
    ages = np.arange(length, dtype=float)  # 0-based tyre age on each lap
    deg = deg_factor * (spec.deg_rate * ages + spec.cliff_rate * np.maximum(
        0.0, ages - spec.cliff_age + 1
    ))
    warmup = np.zeros(length)
    if length > 0:
        warmup[0] = spec.warmup
    laps_remaining = laps_remaining_at_stint_start - np.arange(length)
    # Fuel load falls as the race progresses, so early laps are slower.
    # This term depends only on lap number, not on the strategy, so it
    # shifts every candidate's total equally; it is kept so the absolute
    # lap-time trajectory looks realistic (roughly 3 s across a race).
    fuel = FUEL_EFFECT_PER_LAP * np.maximum(laps_remaining - 1, 0)
    return base_lap + pace_offset + spec.offset + deg + warmup + fuel


def strategy_lap_times(
    strategy: Strategy, circuit: CircuitSpec, pace_offset: float
) -> np.ndarray:
    """Deterministic green-flag lap times for a full race (no pit loss)."""
    chunks = []
    remaining = circuit.laps
    for compound, length in strategy.stints:
        chunks.append(
            stint_lap_times(compound, length, circuit.base_lap, pace_offset,
                            remaining, circuit.deg_factor)
        )
        remaining -= length
    return np.concatenate(chunks)


def deterministic_total_time(
    strategy: Strategy,
    circuit: CircuitSpec,
    pace_offset: float,
    stationary_stop: float = 2.4,
) -> float:
    """Green-flag race time + pit lane loss + stationary time per stop."""
    green = float(strategy_lap_times(strategy, circuit, pace_offset).sum())
    return green + strategy.stops * (circuit.pit_loss + stationary_stop)
