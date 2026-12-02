"""Core data models for PitWall AI.

All times are in seconds. All models are deliberately simple, documented
approximations built on public data concepts (see README "Limits" section).
They are NOT team-grade models: real teams use proprietary tyre, fuel,
power-unit and traffic data that is not publicly available.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class CompoundSpec:
    """One tyre compound's pace behaviour over a stint.

    offset: lap-time offset vs the reference (medium) compound at age 0.
            Negative = faster.
    deg_rate: seconds of lap time lost per lap of tyre age (linear part).
    cliff_age: tyre age (laps) after which extra degradation kicks in.
    cliff_rate: extra seconds lost per lap beyond cliff_age.
    warmup: lap-time penalty on the first lap on a fresh set.
    """

    name: str
    offset: float
    deg_rate: float
    cliff_age: int
    cliff_rate: float
    warmup: float = 0.4


# Reference compound behaviour. These are plausible public-data scale values,
# meant to be replaced by fitted values from FastF1 stint data (Module: TyreLife).
COMPOUNDS: dict[str, CompoundSpec] = {
    "S": CompoundSpec("S", offset=-0.55, deg_rate=0.085, cliff_age=14, cliff_rate=0.10),
    "M": CompoundSpec("M", offset=0.0, deg_rate=0.055, cliff_age=22, cliff_rate=0.07),
    "H": CompoundSpec("H", offset=0.45, deg_rate=0.035, cliff_age=32, cliff_rate=0.05),
}


@dataclass(frozen=True)
class CircuitSpec:
    """A circuit's strategy-relevant parameters.

    pit_loss: total time lost driving through the pit lane vs staying out,
              excluding the stationary stop itself.
    sc_prob: probability of at least one safety car period in the race.
    vsc_prob: probability of at least one virtual safety car period.
    overtake_difficulty: 0 (easy) to 1 (near impossible). Used for the
              traffic-risk estimate when a stop drops a car into the field.
    base_lap: reference lap time for a midfield car on mediums, age 0.
    deg_factor: circuit multiplier on tyre degradation. Street circuits
              like Monaco wear tyres slowly, abrasive tracks like Bahrain
              destroy them. Without this, every circuit strategises alike.
    """

    name: str
    laps: int
    base_lap: float
    pit_loss: float
    sc_prob: float
    vsc_prob: float
    overtake_difficulty: float
    deg_factor: float = 1.0
    max_stint_laps: int | None = None
    """Optional per-set stint cap in laps (e.g. a Pirelli/FIA maximum
    stint length for the race). None means no cap. When set, candidate
    strategies with any stint longer than the cap are not generated."""


@dataclass
class Strategy:
    """A full race strategy: an ordered list of (compound, stint_length)."""

    stints: list[tuple[str, int]]

    @property
    def stops(self) -> int:
        return len(self.stints) - 1

    @property
    def compounds_used(self) -> set[str]:
        return {c for c, _ in self.stints}

    @property
    def stop_laps(self) -> list[int]:
        laps, acc = [], 0
        for _, length in self.stints[:-1]:
            acc += length
            laps.append(acc)
        return laps

    def label(self) -> str:
        parts = "-".join(c for c, _ in self.stints)
        stops = ",".join(str(lap) for lap in self.stop_laps)
        return f"{parts} (pit laps: {stops})"

    def is_legal(self, total_laps: int) -> bool:
        """Dry-race legality: full distance and at least two compounds."""
        return (
            sum(length for _, length in self.stints) == total_laps
            and len(self.compounds_used) >= 2
            and all(length >= 3 for _, length in self.stints)
        )


@dataclass
class SimContext:
    """Random draws shared by every candidate strategy in one evaluation.

    Using common random numbers across candidates makes the comparison
    fairer: the same safety car, the same rival performances and the same
    lap-noise pattern apply to each strategy being ranked.
    """

    n_sims: int
    sc_start: object = None  # np.ndarray[int] or None, -1 = no SC in that sim
    sc_duration: object = None
    vsc_start: object = None
    vsc_duration: object = None
    rival_totals: object = None  # shape (n_sims, n_rivals)
    lap_noise: object = None  # shape (n_sims, laps)
    deg_jitter: object = None  # shape (n_sims,)
    pit_noise: object = None  # shape (n_sims, max_stops)


@dataclass
class StrategyResult:
    strategy: Strategy
    deterministic_time: float
    mean_time: float = 0.0
    p90_time: float = 0.0
    mean_position: float = 0.0
    win_prob: float = 0.0
    podium_prob: float = 0.0
    points_prob: float = 0.0
    traffic_risk: float = 0.0
    notes: list[str] = field(default_factory=list)
