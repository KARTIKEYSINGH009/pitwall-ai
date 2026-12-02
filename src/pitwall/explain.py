"""Plain-English explanations of a recommendation.

Template-based on purpose: the explanation must only state numbers the
simulator actually produced. (An optional LLM layer can rephrase this
text later, but it must never invent numbers, that is a Verity lesson.)
"""
from __future__ import annotations

from .models import COMPOUNDS, CircuitSpec, Strategy, StrategyResult
from .simulator import expected_traffic_cost
from .tyre_model import deterministic_total_time


def first_stop_window(best: Strategy, circuit: CircuitSpec,
                      pace_offset: float, tolerance: float = 1.0):
    """Vary the first stop lap of the recommended plan, rescaling the
    remaining stints to fill the race, and return the laps whose total
    time is within `tolerance` of the best variant. Works for any number
    of stops (pit_window() in strategist.py is the 1-stop special case)."""
    compounds = [c for c, _ in best.stints]
    orig_first = best.stints[0][1]
    rest_total = circuit.laps - orig_first
    rest_props = [length / rest_total for _, length in best.stints[1:]]
    times = {}
    for first in range(max(4, orig_first - 10), min(circuit.laps - 8, orig_first + 10) + 1):
        remaining = circuit.laps - first
        lengths, acc = [], 0
        for i, p in enumerate(rest_props):
            if i == len(rest_props) - 1:
                lengths.append(remaining - acc)
            else:
                lengths.append(max(3, round(p * remaining)))
                acc += lengths[-1]
        s = Strategy(list(zip(compounds, [first] + lengths)))
        if s.is_legal(circuit.laps):
            times[first] = (deterministic_total_time(s, circuit, pace_offset)
                            + expected_traffic_cost(s, circuit))
    if not times:
        return None
    best_lap = min(times, key=times.get)
    good = [lap for lap, t in times.items() if t <= times[best_lap] + tolerance]
    return best_lap, min(good), max(good)


def undercut_payback_laps(circuit: CircuitSpec, old: str, new: str) -> float:
    """Laps for a fresh set of `new` to repay the pit loss vs staying on `old`.

    Fresh-tyre advantage per lap at age ~10 on the old set vs age 0 on new.
    """
    o, n = COMPOUNDS[old], COMPOUNDS[new]
    old_pace = o.offset + circuit.deg_factor * o.deg_rate * 10
    new_pace = n.offset
    advantage = old_pace - new_pace
    if advantage <= 0:
        return float("inf")
    return (circuit.pit_loss + 2.4) / advantage


def explain(best: StrategyResult, runner_up: StrategyResult | None,
            circuit: CircuitSpec, pace_offset: float, n_sims: int) -> str:
    s = best.strategy
    lines = []
    lines.append(
        f"Recommended: {s.label()} at {circuit.name} "
        f"({s.stops} stop{'s' if s.stops != 1 else ''}, {n_sims:,} simulated races)."
    )
    lines.append(
        f"Expected finish P{best.mean_position:.1f} on average, "
        f"win {best.win_prob:.0%}, podium {best.podium_prob:.0%}, "
        f"points {best.points_prob:.0%}. Mean race time {best.mean_time:.1f}s, "
        f"bad-day (90th percentile) {best.p90_time:.1f}s."
    )
    if s.stops >= 1:
        first_pair = (s.stints[0][0], s.stints[1][0])
        window = first_stop_window(s, circuit, pace_offset)
        if window is not None:
            best_lap, w0, w1 = window
            lines.append(
                f"Pit window for the first stop ({first_pair[0]} to {first_pair[1]}): "
                f"laps {w0} to {w1} are all within 1.0s of the best first-stop lap ({best_lap}) "
                f"for this plan. That window is your safety car reaction range, "
                f"not just a single lap."
            )
        payback = undercut_payback_laps(circuit, s.stints[0][0], s.stints[1][0])
        if payback == float("inf") or payback > 40:
            payback_text = ("never fully repays it on pace alone"
                            if payback == float("inf")
                            else f"needs roughly {payback:.0f} laps")
            lines.append(
                f"Undercut maths: a fresh {s.stints[1][0]} does NOT repay the "
                f"{circuit.pit_loss + 2.4:.1f}s stop cost quickly at this circuit "
                f"({payback_text}), so the undercut threat is low. "
                f"Track position and the overcut rule here, that is why long stints win."
            )
        else:
            lines.append(
                f"Undercut maths: a fresh {s.stints[1][0]} repays the "
                f"{circuit.pit_loss + 2.4:.1f}s stop cost in about {payback:.0f} laps, "
                f"so a rival stopping inside that range is a real threat, "
                f"cover them or commit to the overcut, do not drift between plans."
            )
    if best.traffic_risk >= 0.6:
        lines.append(
            f"Traffic risk is HIGH ({best.traffic_risk:.2f}): at this circuit track "
            f"position is precious and the stop drops the car into the midfield window."
        )
    elif best.traffic_risk <= 0.3:
        lines.append(
            f"Traffic risk is low ({best.traffic_risk:.2f}): overtaking here is "
            f"workable, so pace, not position defence, drives the call."
        )
    if runner_up is not None:
        lines.append(
            f"Next best is {runner_up.strategy.label()}: expected P{runner_up.mean_position:.1f}, "
            f"{runner_up.mean_time - best.mean_time:+.1f}s mean time vs the recommendation. "
            f"The gap between plans is the price of being wrong, small gaps mean "
            f"flexibility is worth more than commitment."
        )
    lines.append(
        f"Safety car probability at this circuit is modelled at {circuit.sc_prob:.0%}: "
        f"every result above already includes those futures, including cheap stops under yellows."
    )
    return "\n".join(lines)
