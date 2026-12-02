"""Built-in circuit parameters.

Values are public-knowledge scale estimates (race lap counts are factual;
pit loss, safety car rates, base laps and degradation factors are documented
approximations for the v0.1 model, to be replaced by values measured from
FastF1 data). Argument order: laps, base_lap, pit_loss, sc_prob, vsc_prob,
overtake_difficulty, deg_factor.
"""
from __future__ import annotations

from .models import CircuitSpec

CIRCUITS: dict[str, CircuitSpec] = {
    "bahrain": CircuitSpec("Bahrain (Sakhir)", 57, 93.0, 22.0, 0.45, 0.35, 0.35, 1.25),
    "jeddah": CircuitSpec("Jeddah Corniche", 50, 90.0, 21.0, 0.70, 0.45, 0.55, 0.80),
    "melbourne": CircuitSpec("Melbourne (Albert Park)", 58, 82.0, 21.0, 0.55, 0.40, 0.55, 0.85),
    "monaco": CircuitSpec("Monaco", 78, 76.0, 19.0, 0.65, 0.40, 0.98, 0.50),
    "barcelona": CircuitSpec("Barcelona-Catalunya", 66, 79.0, 22.0, 0.30, 0.30, 0.70, 1.15),
    "silverstone": CircuitSpec("Silverstone", 52, 91.0, 19.0, 0.45, 0.35, 0.40, 1.00),
    "spa": CircuitSpec("Spa-Francorchamps", 44, 108.0, 20.0, 0.55, 0.40, 0.35, 0.90),
    "monza": CircuitSpec("Monza", 53, 83.0, 24.0, 0.40, 0.35, 0.30, 0.70),
    "singapore": CircuitSpec("Singapore (Marina Bay)", 62, 97.0, 26.0, 0.85, 0.55, 0.90, 0.85),
    "suzuka": CircuitSpec("Suzuka", 53, 93.0, 20.0, 0.40, 0.35, 0.60, 1.10),
    "austin": CircuitSpec("Austin (COTA)", 56, 98.0, 21.0, 0.45, 0.40, 0.45, 1.05),
    "yas_marina": CircuitSpec("Abu Dhabi (Yas Marina)", 58, 86.0, 22.0, 0.35, 0.30, 0.65, 0.90),
    # Las Vegas Strip Circuit, added 2026-11-21 for the 2026 Las Vegas GP.
    # Factual, formula1.com 2026 need-to-know: 50 laps, 6.201 km, lap record
    # 1:33.365 (Verstappen, 2025), SC probability 33%, VSC 67% (previous
    # three Vegas races), pit stop time loss 19.96 s incl. 2.5 s stop.
    # Estimates, same v0.1 scale as the other circuits: base_lap 95.0 s
    # (2025 median clean pace was ~95.1 s, fastest race lap 93.365 s),
    # overtake 0.40 (long straights, DRS), deg_factor 0.80 (cold night
    # street circuit; 2025 winner did a 25/25 M-H one-stop).
    "las_vegas": CircuitSpec("Las Vegas (Strip Circuit)", 50, 95.0, 20.0, 0.33, 0.67, 0.40, 0.80),
    # Lusail International Circuit, added 2026-11-27 for the 2026 Qatar GP.
    # Factual, formula1.com 2026 need-to-know: 57 laps, 5.419 km, lap record
    # 1:22.384 (Norris, 2024), SC probability 75%, VSC 50% (previous four
    # Qatar races), pit stop time loss 26.17 s. Pirelli/FIA: 27-lap maximum
    # per tyre set, so the race is a minimum two-stop (57 laps, 3 stints);
    # enforced via max_stint_laps=27. Compounds C1 Hard, C2 Medium, C3 Soft.
    # Estimates, same v0.1 scale as the other circuits: base_lap 84.0 s
    # (2025 fastest race lap 82.996 s, pole 79.387 s, typical clean race
    # laps ~83-85 s), overtake 0.55 (41 overtakes in 2025), deg_factor 0.75
    # (high wear but limited pace degradation per Pirelli).
    "lusail": CircuitSpec("Lusail (Qatar)", 57, 84.0, 26.2, 0.75, 0.50, 0.55, 0.75, max_stint_laps=27),
}


def get_circuit(key: str) -> CircuitSpec:
    try:
        return CIRCUITS[key.lower()]
    except KeyError:
        raise SystemExit(
            f"Unknown circuit '{key}'. Available: {', '.join(sorted(CIRCUITS))}"
        ) from None
