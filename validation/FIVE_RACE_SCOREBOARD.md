# PitWall 5-race strategy scoreboard

Date: 2026-12-14. Local only, nothing pushed or deployed.

## Verdict, plainly

**The default arm does not beat v0.1 across five races.** On 126 paired
strategy calls the seeded-shrinkage default scores 74/126 (58.7%)
against v0.1's 78/126 (61.9%). Stop timing, the hard part, is
24/70 (34.3%) default vs 26/70 (37.1%) v0.1. Win-probability quality
also favours v0.1: mean multiclass Brier 0.595 default vs 0.499 v0.1,
mean winner log-loss 1.24 vs 0.86, winner favourite at 28/51
checkpoints default vs 30/51 v0.1.

The Abu Dhabi-only gate (17/26 default vs 15/26 v0.1, different
checkpoint/ego protocol, FP2_SPRINT_SEEDING.md) does not generalise.
Las Vegas is the main damage: default 11/18 vs v0.1 16/18, with
Antonelli priced favourite at 69-78% through lap 30 while Verstappen
led and won. Singapore also favours v0.1 (10/22 vs 12/22). Default
wins COTA (18/26 vs 17/26) and Abu Dhabi (20/30 vs 18/30) and ties
Qatar (15/30).

Paired calls: both hit 68, both miss 42, default-only 6, v0.1-only 10.
The gap is 4 calls in 126, inside noise for a superiority claim either
way, but there is no five-race evidence that the filter arm is better,
and the probability metrics lean the other way. Do not quote the
Abu Dhabi 17/26 as the headline without this table next to it.

## Scoreboard

Protocol below. Strategy hit = recommended first stop within +/-2 laps
of actual next stop. Timing = a stop was still to come. No-stop =
correctly calling stay-out, which inflates the headline and is split
out. Brier/log-loss over checkpoints, lower is better.

| Race (winner) | Arm | Strategy | Timing | No-stop | VER | Winner fav | Brier | Log-loss |
|---|---|---|---|---|---|---|---|---|
| Singapore (VER) | default | 10/22 | 4/13 | 6/9 | 5/11 | 9/11, first L5 | 0.418 | 0.785 |
| Singapore (VER) | v0.1 | 12/22 | 6/13 | 6/9 | 5/11 | 9/11, first L5 | 0.310 | 0.490 |
| COTA (ANT) | default | 18/26 | 8/15 | 10/11 | 8/10 | 8/10, first L5 | 0.223 | 0.407 |
| COTA (ANT) | v0.1 | 17/26 | 7/15 | 10/11 | 7/10 | 8/10, first L5 | 0.246 | 0.413 |
| Las Vegas (VER) | default | 11/18 | 1/6 | 10/12 | 5/9 | 3/9, first L35 | 1.101 | 2.572 |
| Las Vegas (VER) | v0.1 | 16/18 | 4/6 | 12/12 | 8/9 | 5/9, first L20 | 0.640 | 1.597 |
| Qatar (ANT) | default | 15/30 | 4/19 | 11/11 | 5/10 | 5/10, first L30 | 0.407 | 0.670 |
| Qatar (ANT) | v0.1 | 15/30 | 4/19 | 11/11 | 5/10 | 4/10, first L35 | 0.638 | 0.886 |
| Abu Dhabi (VER) | default | 20/30 | 7/17 | 13/13 | 9/11 | 3/11, first L35 | 0.866 | 1.883 |
| Abu Dhabi (VER) | v0.1 | 18/30 | 5/17 | 13/13 | 7/11 | 4/11, first L20 | 0.676 | 1.011 |
| **Total** | **default** | **74/126** | **24/70** | **50/56** | **32/51** | **28/51** | **0.595** | **1.241** |
| **Total** | **v0.1** | **78/126** | **26/70** | **52/56** | **32/51** | **30/51** | **0.499** | **0.860** |

Win probabilities sum to 1.000 at all 102 arm-checkpoints. Worst
checkpoint 28.8 s (Qatar default), inside a real lap, over the ~30 s
comfort bar nowhere. Per-race wall time 88-150 s per arm.

## Protocol

Fixed before running the four non-Abu-Dhabi races, following
GEMINI_RECRUITER_PLAN.md (aggregate ~100+ decisions, default vs v0.1):

- Races: the five dry 2026 races with complete cached OpenF1 data,
  same five as the pace harness: Singapore 11388 (62 laps), COTA
  11396 (56), Las Vegas 11420 (50), Qatar 11428 (57), Abu Dhabi
  11436 (58). All eight endpoints per session were already in
  `.openf1_cache`; no network fetch was needed.
- Arms paired on identical checkpoints, egos and seeds: default
  (1D tyre filter + shrinkage alpha + FP2/Sprint seeding, causal per
  checkpoint) vs v0.1 (frozen tyre estimates, empirical alpha).
  Seeding sessions: Singapore FP1 11378 (Sprint wet), COTA FP2 11390,
  Las Vegas FP3 11415 (FP1/FP2 wet), Qatar FP2 11422, Abu Dhabi
  FP2 11430.
- Circuit config from `src/pitwall/circuits.py` (laps, base lap, pit
  loss, SC/VSC rates, deg factor as kappa) with v0.1 tyre arrays.
  Abu Dhabi reproduces `build_yas_marina_config` exactly (unit-tested).
- Checkpoints uniform: every 5 laps, lap 5 to largest multiple of 5
  <= n_laps - 3 (51 checkpoints total).
- Egos: leader, P2, Verstappen, distinct and running (126 calls).
  The Abu Dhabi gate used leader + Verstappen only, so its 17/26 is
  not directly comparable to the Abu Dhabi row here (20/30).
- Sims: re-plan 1,500, win 500, grid step 4, 12 finalists, seed base
  20261206, same as the Abu Dhabi replay.
- Winner from the OpenF1 position endpoint's final classification.
  `live_loop.actual_final_order` is not used: it ranks by cumulative
  lap time, which puts retired/lapped cars first (it returns Bottas
  as Abu Dhabi winner). That bug is recorded here, not fixed in
  live_loop under this task's scope.

## Lap-data repair (required, audited)

`build_live_state` reconstructs gaps from cumulative lap durations.
Outside Abu Dhabi the cached lap data breaks that: missing lap rows
(Qatar lap 22 for 8 cars) and NaN durations on non-final laps
(Las Vegas Lawson lap 1, a 258.3 s repair stop) make cars ~90 s
falsely fast and produce false leaders (Lawson "led" Las Vegas,
Hamilton "led" Qatar, Colapinto "led" Singapore lap 30 before repair).

`scripts/five_race_scoreboard.py` repairs by timestamp arithmetic
only, no invented pace: NaN duration from next lap's start time,
missing row inserted from neighbouring timestamps, final-lap NaN row
dropped so a retirement reads as retired. 27 repairs across five
races, each listed in the JSON (`lap_repairs`) and stdout files.
Leaders after repair match the position endpoint. The repaired frame
feeds both state builder and tyre filter. Unit-tested in
`tests/test_five_race_scoreboard.py` (3 tests).

## Honest limits and blockers

- **Default arm not proven better.** Five races say parity-to-worse.
  Keeping it as default is now a judgement call against this evidence,
  not a measured win. Las Vegas seeded from FP3 on a wet weekend and
  priced Antonelli far too strong; whether that is seeding, shrinkage
  alpha, or cold-track compound behaviour is not isolated here.
- Stop timing is weak in both arms (about one in three). The
  headline 59-62% is carried by no-stop calls (50-52/56). Any public
  claim must carry the timing split.
- Qatar's 27-lap maximum stint rule (circuits.py) is not enforced by
  the live candidate enumeration, so Qatar recommendations could in
  principle plan illegal stints. Actual Qatar stops were early
  (lap 11 for the leaders) and both arms missed them (4/19 timing).
- Circuit base laps, pit losses and deg factors for Singapore, COTA,
  Las Vegas and Qatar are v0.1 scale estimates from circuits.py, not
  fitted per circuit. Alpha pace is measured from race data, which
  absorbs some of that, but pit-loss error directly moves stop calls.
- Rival cars follow generic plans, not real future stops (using real
  stops would leak the future). Win probabilities assume no further
  SC/VSC and no reactive covering, as in the Abu Dhabi replay.
- Replay, not live: full data known in advance, state rebuilt from
  complete lap times, no timing delay. Bahrain live feed, MQTT and
  OpenF1 Sponsor tier remain unbuilt/unbought.
- 500 win sims: Monte Carlo SE about 2 points on a 40% probability.
  Brier/log-loss differences at Las Vegas and Abu Dhabi are far
  larger than that; the 4-call strategy gap is not.
- The first combined run was killed (SIGTERM, cause unknown) during
  Qatar after completing Singapore, COTA and Las Vegas. Races were
  rerun individually; the three completed races reproduced identical
  scores, and per-race JSONs were merged into the combined file.

## Files and reproduction

- `scripts/five_race_scoreboard.py`: harness (protocol in docstring).
- `validation/five_race_scoreboard_results.json`: merged results,
  per-checkpoint rows, repairs, paired discordant counts.
- `validation/five_race_scoreboard_<race>.json` and
  `..._<race>_stdout.txt`: per-race outputs.
- `tests/test_five_race_scoreboard.py`: checkpoints, config parity,
  lap repair.

Reproduce one race (about 3-5 minutes, cached data):

```
PYTHONPATH=src .venv/bin/python -u scripts/five_race_scoreboard.py \
    --races qatar --out validation/five_race_scoreboard_qatar.json
```

All five: omit `--races` (about 20 minutes; run per race if the
shell kills long jobs).
