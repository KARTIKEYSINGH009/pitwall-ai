"""Command line interface.

Usage:
    python -m pitwall.cli circuits
    python -m pitwall.cli recommend --circuit silverstone --pace-offset 0.3
    python -m pitwall.cli recommend --circuit monaco --start-compound M --sims 5000
"""
from __future__ import annotations

import argparse
import json

from .circuits import CIRCUITS, get_circuit
from .explain import explain
from .strategist import recommend


def main() -> None:
    parser = argparse.ArgumentParser(prog="pitwall", description="PitWall AI: Monte Carlo F1 race strategist")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("circuits", help="List built-in circuits")

    rec = sub.add_parser("recommend", help="Recommend a strategy for one car")
    rec.add_argument("--circuit", required=True)
    rec.add_argument("--pace-offset", type=float, default=0.0,
                     help="Car pace vs reference in s/lap (negative = faster). Default 0.0")
    rec.add_argument("--start-compound", choices=["S", "M", "H"], default=None)
    rec.add_argument("--sims", type=int, default=2000)
    rec.add_argument("--seed", type=int, default=42)
    rec.add_argument("--json", action="store_true", help="Machine-readable output")

    args = parser.parse_args()

    if args.cmd == "circuits":
        for key, c in sorted(CIRCUITS.items()):
            print(f"{key:12s} {c.name:28s} laps={c.laps:3d} pit_loss={c.pit_loss:.0f}s "
                  f"SC={c.sc_prob:.0%} overtake_difficulty={c.overtake_difficulty:.2f}")
        return

    circuit = get_circuit(args.circuit)
    results = recommend(
        circuit,
        pace_offset=args.pace_offset,
        start_compound=args.start_compound,
        n_sims=args.sims,
        seed=args.seed,
    )

    if args.json:
        print(json.dumps([
            {
                "strategy": r.strategy.label(),
                "mean_time_s": round(r.mean_time, 1),
                "p90_time_s": round(r.p90_time, 1),
                "mean_position": round(r.mean_position, 2),
                "win_prob": round(r.win_prob, 3),
                "podium_prob": round(r.podium_prob, 3),
                "points_prob": round(r.points_prob, 3),
                "traffic_risk": r.traffic_risk,
            } for r in results
        ], indent=2))
        return

    print(f"\nPitWall AI: {circuit.name}, car pace offset {args.pace_offset:+.2f} s/lap, "
          f"{args.sims:,} Monte Carlo races per finalist\n")
    print(f"{'#':<3} {'Strategy':<28} {'MeanPos':>7} {'Win':>5} {'Podium':>6} {'Points':>6} {'MeanTime':>9} {'P90':>9}")
    for i, r in enumerate(results, 1):
        print(f"{i:<3} {r.strategy.label():<28} {r.mean_position:>7.2f} {r.win_prob:>5.0%} "
              f"{r.podium_prob:>6.0%} {r.points_prob:>6.0%} {r.mean_time:>9.1f} {r.p90_time:>9.1f}")
    print()
    print(explain(results[0], results[1] if len(results) > 1 else None,
                  circuit, args.pace_offset, args.sims))
    print()


if __name__ == "__main__":
    main()
