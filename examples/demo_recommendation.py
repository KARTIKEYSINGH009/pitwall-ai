"""Runnable demo: recommendation for a front-running car at Silverstone."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from pitwall.circuits import get_circuit
from pitwall.explain import explain
from pitwall.strategist import recommend

if __name__ == "__main__":
    circuit = get_circuit("silverstone")
    results = recommend(circuit, pace_offset=0.3, n_sims=2000, seed=42)
    for i, r in enumerate(results, 1):
        print(f"{i}. {r.strategy.label():28s} mean P{r.mean_position:.2f} "
              f"win {r.win_prob:.0%} podium {r.podium_prob:.0%} "
              f"mean time {r.mean_time:.1f}s")
    print()
    print(explain(results[0], results[1], circuit, 0.3, 2000))
