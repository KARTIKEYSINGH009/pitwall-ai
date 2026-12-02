# PitWall AI: Monte Carlo Formula 1 Race Strategist

An open, explainable race strategy engine. Real pit walls rank strategies by
running thousands of Monte Carlo simulated races, not by gut feel. The tools
they use are proprietary and secret. PitWall AI rebuilds that method in the
open, on public data concepts, so anyone can run it, read it, and audit it:
students, junior series teams, sim racers, analysts and fans.

Built by Kartikey Singh (CSE, AI/ML).

## What it does

Given a circuit and a car's pace, PitWall AI:

1. Generates every legal 1-stop and 2-stop strategy (FIA two-compound rule).
2. Ranks them exactly under a deterministic lap-time model (compound pace,
   linear degradation plus a cliff, warm-up, fuel burn-off, circuit-specific
   degradation factor, pit loss, expected traffic cost).
3. Takes the best plans, including the best of each strategy family, and
   re-ranks them across **thousands of Monte Carlo simulated races** with
   shared random futures: lap noise, degradation uncertainty, pit stop
   variance, and safety car / virtual safety car timing, including cheap
   stops under yellows.
4. Reports expected finishing position, win / podium / points probabilities,
   mean and bad-day (P90) race time, traffic risk, the pit window (not just a
   lap), undercut payback maths, and a plain-English race engineer briefing
   generated only from numbers the simulator actually produced.

## Quick start

```bash
pip install numpy
PYTHONPATH=src python -m pitwall.cli circuits
PYTHONPATH=src python -m pitwall.cli recommend --circuit silverstone --pace-offset 0.3
PYTHONPATH=src python -m pitwall.cli recommend --circuit monaco --pace-offset 0.2 --sims 5000
python examples/demo_recommendation.py
python -m unittest discover -s tests        # 8 tests
streamlit run app.py                        # dashboard (needs streamlit, pandas)
```

## Verified sample output (v0.1.0, 2,000 sims per finalist, seed 42)

| Scenario | Recommended | Mean pos | Notes |
|---|---|---|---|
| Silverstone, car +0.30 s/lap | M-S, pit lap 30 | P6.3 | Pit window laps 28-33 within 1.0 s; points 100% |
| Monaco, car +0.20 s/lap | S-M-M, pit laps 20, 52 | P5.2 | Best 1-stop (M-S, lap 46) only +3.4 s back: at Monaco the call hinges on traffic assumptions, model says so openly |
| Bahrain, car +0.00 s/lap | H-M, pit lap 32 | P4.8 | High degradation rewards the long first stint on hards |
| Singapore, car +0.50 s/lap | H-S, pit lap 42 | P7.6 | Late stop maximises safety car leverage at an 85% SC-probability circuit |

Full explanation sample (Silverstone):

```
Recommended: M-S (pit laps: 30) at Silverstone (1 stop, 2,000 simulated races).
Expected finish P6.3 on average, win 0%, podium 2%, points 100%.
Pit window for the first stop (M to S): laps 28 to 33 are all within 1.0s
of the best first-stop lap (30) for this plan.
Undercut maths: a fresh S repays the 21.4s stop cost in about 19 laps,
so a rival stopping inside that range is a real threat.
```

## Architecture

See `docs/ARCHITECTURE.md`. In short: `tyre_model` (trajectories) ->
`strategist` (candidate search + deterministic shortlist) -> `simulator`
(Monte Carlo with common random numbers across finalists) -> `explain`
(template briefing, no invented numbers) -> CLI and Streamlit dashboard.
`data_loader` optionally estimates base pace and pit loss from a real
session using FastF1.

## Data and limits, read this before quoting results

- Circuit parameters (pit loss, safety car rates, degradation factors) are
  documented public-scale estimates in `src/pitwall/circuits.py`, not
  measured team data. Lap counts are factual.
- Public F1 data has **no** fuel loads, tyre temperatures, power-unit modes
  or setup information. Real teams model with that data; this engine cannot.
- Rivals are total-time distributions around their own best strategy, not
  interacting agents. Traffic is an expected-cost model, not car-by-car
  simulation. No weather transitions.
- This project is not affiliated with, endorsed by, or used by any Formula 1
  team. It is a learning and analysis tool that demonstrates the method.

## Roadmap

- v0.2: Fit tyre and circuit parameters from real FastF1 sessions
  (TyreLife module), historical race replay validation table.
- v0.3: Live mode on OpenF1 timing, rival undercut alerts during a race.
- v0.4: 2026 energy deployment module (MGU-K clipping detection and
  deployment optimisation).
- v0.5: Race engineer copilot: team radio summarisation and structured
  Plan A/B/C tracking.

## Why this exists

Strategy is where races are won with maths. The gap is not that top teams
lack tools, they run billions of simulations. The gap is that nothing open,
explainable and reproducible exists for everyone else. That is what this is.

## License

MIT
