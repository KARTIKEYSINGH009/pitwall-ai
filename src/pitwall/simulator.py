"""Monte Carlo race simulator.

Method (the same family of method real pit walls use, at public-data scale):
run the same race thousands of times with shared random draws, varying
  * per-lap pace noise (driver consistency),
  * tyre degradation jitter (the model's deg rate is uncertain),
  * pit stop stationary time,
  * safety car / virtual safety car timing (a stop under SC/VSC is cheap,
    which is why strategists gamble on them),
and score each candidate strategy across all of those futures instead of
one deterministic guess.

Simplifications, stated honestly (v0.1):
  * Rivals are represented by total-time distributions around their own
    deterministic best strategy, not by fully interacting agents.
  * Traffic is a risk score, not a car-by-car interaction model.
  * No weather transitions, no DRS trains, no power-unit modes.
"""
from __future__ import annotations

import numpy as np

from .models import CircuitSpec, SimContext, Strategy
from .tyre_model import deterministic_total_time, strategy_lap_times

STATIONARY_STOP = 2.4
TRAFFIC_COST_SCALE = 10.0  # expected seconds lost per stop to traffic at a
# circuit with overtake_difficulty 1.0 in the busiest pit window
SC_LAP_COST = 22.0  # extra seconds on each full safety car lap (all cars)
VSC_LAP_COST = 10.0
SC_PIT_LOSS_FACTOR = 0.45  # pit loss under SC is roughly halved or better
VSC_PIT_LOSS_FACTOR = 0.65

# Default field: 19 rivals' pace offsets vs the reference car (s/lap).
# Roughly the front-to-back spread of a modern F1 field.
DEFAULT_FIELD_OFFSETS = np.array(
    [-0.55, -0.35, -0.20, -0.05, 0.10, 0.25, 0.40, 0.55, 0.70, 0.85,
     1.00, 1.15, 1.30, 1.45, 1.60, 1.80, 2.00, 2.25, 2.50]
)


def default_rival_strategy(circuit: CircuitSpec) -> Strategy:
    """A sensible generic rival plan: one stop, medium to hard."""
    first = max(10, int(circuit.laps * 0.45))
    return Strategy([("M", first), ("H", circuit.laps - first)])


def make_context(
    circuit: CircuitSpec,
    n_sims: int,
    seed: int = 42,
    focal_pace_offset: float = 0.0,
    lap_sigma: float = 0.28,
    field_offsets: np.ndarray | None = None,
) -> SimContext:
    rng = np.random.default_rng(seed)
    offsets = DEFAULT_FIELD_OFFSETS if field_offsets is None else field_offsets

    def draw_events(prob: float, min_dur: int, max_dur: int) -> tuple[np.ndarray, np.ndarray]:
        starts = np.full(n_sims, -1, dtype=int)
        durations = np.zeros(n_sims, dtype=int)
        happens = rng.random(n_sims) < prob
        n = int(happens.sum())
        if n:
            starts[happens] = rng.integers(5, max(6, circuit.laps - 8), size=n)
            durations[happens] = rng.integers(min_dur, max_dur + 1, size=n)
        return starts, durations

    sc_start, sc_dur = draw_events(circuit.sc_prob, 3, 6)
    vsc_start, vsc_dur = draw_events(circuit.vsc_prob, 2, 3)

    # Rival totals: their deterministic best total plus race-long noise,
    # their expected traffic cost, and the SAME safety car lap costs the
    # focal car pays (yellows slow everyone, omitting them for rivals
    # would systematically bias positions against the focal car).
    rival_strategy = default_rival_strategy(circuit)
    rival_base = np.array(
        [deterministic_total_time(rival_strategy, circuit, float(o))
         + expected_traffic_cost(rival_strategy, circuit) for o in offsets]
    )
    race_sigma = 4.5  # seconds of total-time spread for a rival across futures
    rival_totals = rival_base[None, :] + rng.normal(0, race_sigma, size=(n_sims, len(offsets)))
    rival_totals = (rival_totals
                    + (sc_dur * SC_LAP_COST)[:, None]
                    + (vsc_dur * VSC_LAP_COST)[:, None])
    # Rivals also gain if their stop lands under a safety car.
    rival_stop_lap = rival_strategy.stop_laps[0]
    for starts, durs, factor in ((sc_start, sc_dur, SC_PIT_LOSS_FACTOR),
                                 (vsc_start, vsc_dur, VSC_PIT_LOSS_FACTOR)):
        under = (starts >= 0) & (rival_stop_lap >= starts) & (rival_stop_lap < starts + durs)
        rival_totals[under] -= circuit.pit_loss * (1 - factor)

    return SimContext(
        n_sims=n_sims,
        sc_start=sc_start,
        sc_duration=sc_dur,
        vsc_start=vsc_start,
        vsc_duration=vsc_dur,
        rival_totals=rival_totals,
        lap_noise=rng.normal(0, lap_sigma, size=(n_sims, circuit.laps)),
        deg_jitter=rng.normal(1.0, 0.15, size=n_sims),
        pit_noise=np.abs(rng.normal(0, 0.35, size=(n_sims, 3))),
    )


def _event_mask(n_sims: int, laps: int, starts: np.ndarray, durations: np.ndarray) -> np.ndarray:
    lap_idx = np.arange(laps)[None, :]
    start = starts[:, None]
    end = (starts + durations)[:, None]
    return (starts[:, None] >= 0) & (lap_idx >= start) & (lap_idx < end)


def simulate_strategy(
    strategy: Strategy,
    circuit: CircuitSpec,
    pace_offset: float,
    ctx: SimContext,
) -> dict:
    """Simulate the focal car under one strategy. Returns totals + positions."""
    n_sims, laps = ctx.n_sims, circuit.laps
    base_times = strategy_lap_times(strategy, circuit, pace_offset)  # (laps,)

    # Apply per-sim degradation jitter to the degradation component only:
    # rebuild trajectory as base + jitter * (trajectory - clean reference).
    # The clean reference is the same strategy with deg rates zeroed is not
    # available, so jitter scales the age-dependent part approximately by
    # scaling the whole compound trajectory's deviation from lap 1.
    deviation = base_times - base_times[0]
    times = base_times[0] + ctx.deg_jitter[:, None] * deviation[None, :]
    times = times + ctx.lap_noise

    # Safety car / VSC lap costs apply to everyone (position-neutral in this
    # model); the strategic effect enters through cheap pit stops below and
    # is exactly why teams gamble on stopping under yellows.
    sc_mask = _event_mask(n_sims, laps, ctx.sc_start, ctx.sc_duration)
    vsc_mask = _event_mask(n_sims, laps, ctx.vsc_start, ctx.vsc_duration)
    times = times + sc_mask * SC_LAP_COST + vsc_mask * VSC_LAP_COST

    totals = times.sum(axis=1) + expected_traffic_cost(strategy, circuit)
    stop_laps = strategy.stop_laps
    for i, stop_lap in enumerate(stop_laps):
        loss = np.full(n_sims, circuit.pit_loss + STATIONARY_STOP)
        under_sc = sc_mask[:, stop_lap] if stop_lap < laps else np.zeros(n_sims, bool)
        under_vsc = vsc_mask[:, stop_lap] if stop_lap < laps else np.zeros(n_sims, bool)
        loss = np.where(under_sc, circuit.pit_loss * SC_PIT_LOSS_FACTOR + STATIONARY_STOP, loss)
        loss = np.where(~under_sc & under_vsc,
                        circuit.pit_loss * VSC_PIT_LOSS_FACTOR + STATIONARY_STOP, loss)
        totals = totals + loss + ctx.pit_noise[:, i]

    positions = 1 + (ctx.rival_totals < totals[:, None]).sum(axis=1)
    return {"totals": totals, "positions": positions}


def _crowding(stop_lap: int, circuit: CircuitSpec) -> float:
    frac = stop_lap / circuit.laps
    return float(np.exp(-((frac - 0.45) ** 2) / (2 * 0.18**2)))


def traffic_risk(strategy: Strategy, circuit: CircuitSpec) -> float:
    """0-1 estimate: stopping into a crowded midfield at a hard-to-pass
    circuit is risky. Peaks for stops in the busiest window (laps 30-60%)."""
    risk = 0.0
    for lap in strategy.stop_laps:
        risk = max(risk, _crowding(lap, circuit) * circuit.overtake_difficulty)
    return round(risk, 3)


def expected_traffic_cost(strategy: Strategy, circuit: CircuitSpec) -> float:
    """Expected seconds lost to traffic after each stop: rejoining in a
    crowd at a circuit where passing is hard costs real time, and it is
    charged to the strategy's total so a two-stop at Monaco is not free."""
    return float(sum(
        _crowding(lap, circuit) * circuit.overtake_difficulty * TRAFFIC_COST_SCALE
        for lap in strategy.stop_laps
    ))
