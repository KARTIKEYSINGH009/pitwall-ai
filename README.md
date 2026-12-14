# PitWall AI: Monte Carlo Formula 1 Race Strategist

An open, explainable race strategy engine. Real pit walls rank strategies by
running thousands of Monte Carlo simulated races, not by gut feel. The tools
they use are proprietary. PitWall AI rebuilds that method in the open, on
public data, so anyone can run it, read it, and audit it.

Built by Kartikey Singh, automotive AI and simulation software developer.

**Live showcase:** [Cursira](https://cursira.vercel.app), with an interactive
[strategy Playground](https://cursira.vercel.app/playground). The site source
lives in `site/` in this repository. There is one repository for the engine
and the showcase.

## Reproduce in one command

Requires Python 3 and numpy (`pip install numpy`, or use a virtual
environment where the system Python is externally managed).

```bash
PYTHONPATH=src python3 -m pitwall.cli recommend --circuit silverstone --pace-offset 0.3 --sims 2000 --seed 42
```

Verified output, seed 42: recommended **M-S, pit lap 30**, expected finish
**P6.3**, win 0%, podium 2%, points 100%, pit window laps 28 to 33.

Run the full test suite:

```bash
python3 -m unittest discover -s tests
```

126 tests, all passing at the time of this README lock.

## What it does

Given a circuit and a car's pace, PitWall AI:

1. Generates every legal 1-stop and 2-stop strategy (FIA two-compound rule).
2. Ranks them exactly under a deterministic lap-time model (compound pace,
   linear degradation plus a cliff, warm-up, fuel burn-off, circuit-specific
   degradation factor, pit loss, expected traffic cost).
3. Takes the best plans, including the best of each strategy family, and
   re-ranks them across thousands of Monte Carlo simulated races with shared
   random futures: lap noise, degradation uncertainty, pit stop variance, and
   safety car / virtual safety car timing, including cheap stops under
   yellows.
4. Reports expected finishing position, win / podium / points probabilities,
   mean and bad-day (P90) race time, traffic risk, the pit window (not just a
   lap), undercut payback maths, and a plain-English race engineer briefing
   generated only from numbers the simulator actually produced.

More commands:

```bash
PYTHONPATH=src python3 -m pitwall.cli circuits
PYTHONPATH=src python3 -m pitwall.cli recommend --circuit monaco --pace-offset 0.2 --sims 5000 --seed 42
python3 examples/demo_recommendation.py
streamlit run app.py    # dashboard, needs streamlit and pandas
```

## Validation ledger

The live-loop replay default is the **seeded shrinkage tyre filter**: a 1D
Kalman filter per car and compound, an empirical-Bayes pooler across the
field, precision shrinkage on the early-race baseline, and priors seeded from
FP2 / Sprint sessions. It is the default arm in
`scripts/live_replay_abu_dhabi.py` and is locked by
`tests/test_default_arm.py`. The v0.1 estimates remain selectable with
`--no-tyre-filter`.

**Five-race scoreboard, the headline.** Singapore, COTA, Las Vegas, Qatar
and Abu Dhabi, 51 checkpoints, 126 paired strategy calls on identical
checkpoints, egos and seeds. The default arm does not beat v0.1:

| Race | Default | v0.1 | Brier default | Brier v0.1 |
|---|---|---|---|---|
| Singapore | 10/22 | 12/22 | 0.418 | 0.310 |
| COTA | 18/26 | 17/26 | 0.223 | 0.246 |
| Las Vegas | 11/18 | 16/18 | 1.101 | 0.640 |
| Qatar | 15/30 | 15/30 | 0.407 | 0.638 |
| Abu Dhabi | 20/30 | 18/30 | 0.866 | 0.676 |
| **Total** | **74/126 (58.7%)** | **78/126 (61.9%)** | **0.595** | **0.499** |

Stop timing, the hard part, is 24/70 default against 26/70 v0.1; the
headline rate is carried by no-stop calls (50/56 and 52/56). Mean winner
log-loss is 1.24 against 0.86, and the winner is favourite at 28/51
checkpoints for the default against 30/51 for v0.1. Paired calls: both hit
68, both miss 42, default only 6, v0.1 only 10. The 4-call gap is inside
noise for a superiority claim either way, but there is no five-race
evidence that the filter arm is better, and the probability metrics lean
the other way. Las Vegas is the main damage: the default priced Antonelli
favourite at 69 to 78% through lap 30 while Verstappen led and won.
Full protocol, per-checkpoint rows and limits:
`validation/FIVE_RACE_SCOREBOARD.md`. Keeping the filter as default is a
judgement call against this evidence, not a measured win.

Abu Dhabi 2026 single-race gate, 13 checkpoints, 26 strategy calls
(leader and Verstappen only, a different protocol from the Abu Dhabi row
above). Kept on record; five races say it does not generalise:

| Metric | v0.1 | Seeded shrinkage (default) |
|---|---|---|
| Strategy score | 15/26 | **17/26** |
| Pit-timing hits | 4/15 | 6/15 |
| No-more-stops calls | 11/11 | 11/11 |
| Verstappen first favourite | lap 20 | lap 35 (diagnostic, not a gate) |
| Lap 55 Verstappen P(win) | 19% | 12.0% (known limit, see below) |
| Slowest checkpoint compute | 20.1 s | 22.0 s, inside a real lap |

Other arms scored 16/26 to 19/26 depending on the alpha setting. The locked
default is reported at 17/26 for that gate only. Do not quote the Abu Dhabi
17/26 as the headline without the five-race table above next to it. The
higher arms are documented in `validation/EARLY_BASELINE_SHRINKAGE.md` and
`validation/FP2_SPRINT_SEEDING.md`.

Causal pace benchmark, leave-one-race-out over five dry 2026 races: the
filter improves Soft-compound pace prediction by 0.3065 s RMSE and Medium by
0.2325 s against an identical-baseline v0.1 arm. Hard regresses by 0.0157 s.
90% prediction interval coverage is 82.08% against an 83 to 95% bar. Both
misses are documented in `validation/TYRE_FILTER_1D_V2.md` and accepted as a
trade-off, not tuned away.

Fitted parameters, replacing assumptions where the data supports it:

- Overtake probability `0.69 * logistic((pace delta - 1.83) / 1.62)`, fitted
  on 344 real 2026 passes, leave-one-race-out validated
  (`validation/OVERTAKE_FIX.md`).
- Defender cost on a pass 0.85 s, leave-one-race-out folds 0.80 to 0.92
  (`validation/DEFENDER_COST.md`).
- Pressured defender mistake 4% per lap, 0.80 s loss
  (`validation/DEFENDER_MISTAKE.md`).
- 22-car grid adopted (`validation/GRID_22.md`).

## Killed hypotheses

Experiments that failed their pre-set bars and were removed, kept on record:

- **Lift-and-coast detector, killed.** Excess coast on pit-in laps dropped
  0.000 s/lap (n=49, p=0.896) against a 0.50 s/lap kill bar. 2026 battery
  harvesting swamps tyre-management coasting, so the filter is lap-time only
  (`validation/COAST_AUDIT.md`).
- **Offline tyre-degradation regressions, killed.** Residual noise floor is
  about 0.43 s and tyre age correlates with race lap, so race-lap effects
  absorb the degradation being measured and cliff terms are unidentified.
  Replaced with online filtering (`validation/TYRELIFE_V03.md`).
- **Traffic-aware empirical term, not adopted.** Restricting the baseline
  median to clean-air laps priced the reference car slower, the opposite of
  the hypothesised bias. Mechanism refuted, arm dropped
  (`validation/TRAFFIC_AWARE_EMPIRICAL.md`).
- **1D filter v1 and v2 as first printed, killed.** Soft and Medium gains
  passed, Hard and coverage failed. A principled protocol revision followed,
  then the shrinkage integration above. No constants were tuned to flip a
  result (`validation/TYRE_FILTER_1D.md`,
  `validation/TYRE_FILTER_1D_V2.md`).

## v0.2 TyreLife: fitted tyre and circuit parameters

v0.1 tyre and circuit numbers were estimates. v0.2 fits them from real 2026
race data via the [OpenF1 API](https://api.openf1.org/v1): five races, 290
stints, 233 fitted, 4,274 clean laps. The fitter is
`src/pitwall/tyrelife.py`. Full method: `validation/FITTED_VS_ESTIMATED.md`.
Replay table: `validation/TYRELIFE_REPLAY.md`.

| Compound | Deg rate (fitted) | Deg rate (v0.1) | Cliff (fitted) | Cliff (v0.1) |
|---|---|---|---|---|
| Soft | 0.0597 s/lap | 0.085 | not identifiable | age 14, +0.10 |
| Medium | 0.0779 s/lap | 0.055 | not identifiable | age 22, +0.07 |
| Hard | 0.0729 s/lap | 0.035 | age 29, +0.160 | age 32, +0.05 |

Honest result from the replay, four dry races: the fitted call gets the stop
count right in 2 of 4 and the compound order right in 1 of 4, against 4 of 4
and 0 of 4 for the v0.1 estimates. The fitted values are **not** swapped into
`src/pitwall/models.py`. The online filter above is the adopted direction;
the offline fit stays as documented evidence.

## Architecture

See `docs/ARCHITECTURE.md`. In short: `tyre_model` (trajectories) ->
`strategist` (candidate search and deterministic shortlist) -> `simulator`
(Monte Carlo with common random numbers across finalists) -> `explain`
(template briefing, no invented numbers) -> CLI and Streamlit dashboard.
`live_loop` runs the checkpoint replay with the seeded shrinkage filter.
`data_loader` optionally estimates base pace and pit loss from a real session
using FastF1.

## Honest limits, read before quoting results

- **Late-race chaser win probability is understated.** Abu Dhabi lap 55
  Verstappen is priced at 12.0% where roughly 25 to 30% is calibrated. Both
  cars were on tyre age 21 and the advantage was compound at equal age, which
  the model under-prices. Strategy calls are stronger than late win odds.
  Treat late odds for a chasing car as a floor.
- **Default arm not proven better.** Across five races and 126 paired calls
  the seeded shrinkage default scores 74/126 against v0.1 at 78/126, with
  worse Brier (0.595 against 0.499) and log-loss. The gap is inside noise,
  but no five-race evidence favours the default. Stop timing is weak in both
  arms, about one call in three, and the headline rate is carried by
  no-stop calls. 500 win-probability simulations per checkpoint.
- **Coverage miss.** 90% interval coverage is 82.08%, below the 83 to 95%
  bar, and Hard-compound prediction regresses slightly against v0.1.
- **Fuel effect is an assumption.** Fixed at 0.055 s/lap in the live loop and
  not separated from track evolution. A wrong fuel constant shifts absolute
  degradation rates for every compound together. Attacker pace delta in the
  traffic model is likewise still assumed, not fitted.
- **Public data ceiling.** No fuel loads, tyre temperatures, power-unit
  modes or setup information. Real teams model with that data. This engine
  cannot.
- **Rivals are distributions, not agents,** in the pre-race optimiser.
  Traffic is an expected-cost model. No weather transitions. Wet or mixed
  conditions disable the dry filter and fall back to v0.1 heuristics.
- **Sprint seeding leg unvalidated.** No dry Sprint session exists in the
  validation sample, so that leg is built and unit-tested only.
- **Live mode not yet run live.** Historical OpenF1 data is free. Live data
  needs the OpenF1 Sponsor tier. The live feed path is built for replay and
  unverified on a live stream.
- Circuit parameters in `src/pitwall/circuits.py` are documented
  public-scale estimates, not measured team data. Lap counts are factual.
- This project is not affiliated with, endorsed by, or used by any Formula 1
  team.

## Status

Maintained as a validation and real-time systems artifact: Monte Carlo
strategy search, online latent-state estimation, closed-loop multi-agent
simulation, and a public record of what was tested, killed, and kept. The
Cursira showcase and Playground stay live from `site/` in this repository.

## License

MIT
