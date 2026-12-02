# Validation Notes, v0.1.0 (2026-10-23)

## Automated tests (8, all passing, stdlib unittest)
- Two-compound legality and full-distance checks.
- Deterministic model sanity (different compounds, different totals).
- Pit window contains the best stop lap.
- Recommendations are legal, positions in [1, 20], probabilities ordered.
- Same seed reproduces the same recommendation and mean time exactly.
- A car 1.0 s/lap faster finishes better on average than a car 1.0 s/lap
  slower under identical random futures (shared context).
- Candidate generation respects a fixed starting compound.

## Calibration checks done by hand during development (and bugs they caught)
1. First runs put a +0.3 s/lap Silverstone car at P12. Cause: focal car paid
   safety car lap costs, rivals did not. Fixed by charging identical yellow
   lap costs to rival totals. After fix: P6.3, matching the car's pace rank
   in the default field (6 rivals are faster on pace offset).
2. Monaco explanations quoted a 1-stop pit window for a 2-stop plan.
   Fixed with a general first-stop window that rescales remaining stints.
3. Two-stop plans won everywhere because traffic was a score, not a cost.
   Fixed by charging expected traffic cost (circuit difficulty x crowding
   x stops) to every strategy, rivals included.
4. Monaco still leans 2-stop, but the best 1-stop is only +3.4 s and the
   briefing states the undercut does not repay on pace there. Documented as
   a model limit: the Monaco call hinges on traffic, which v0.1 models as
   expected cost only. (Note: Monaco ran a mandatory two-stop rule in 2025.)

## Known weaknesses, stated openly
- Compound and circuit parameters are estimates, not fitted to data yet
  (v0.2 TyreLife fitting is the fix).
- Position model is total-time based: no DRS trains, no blocking, no
  driver errors, no weather.
- Safety car timing is uniform random in a window, real SC probability is
  race-state dependent.

Reproduce every number in the README:
PYTHONPATH=src python -m pitwall.cli recommend --circuit <key> --pace-offset <x> --sims 2000 --seed 42

## First real-world check: COTA, US GP (race 2026-10-26, 01:30 IST)

On record before the race (reference pace, pace offset 0.0, 5,000 sims):
H to S, one stop, pit lap 36, expected P4.5, podium 26%, pit window laps 34-39.

Actual winner: Antonelli, from pole, one stop, M to H, stopping at the end
of lap 24.

Score, kept separate so it is not overread:
- Stop count: right (one stop won).
- Compound order: wrong (M to H won, not H to S).
- Stop timing: outside the 34-39 window, following from the Medium start
  rather than a Hard start.
- Expected P4.5 vs a P1 win is not a like-for-like score: PitWall was a
  reference-pace car, not the pole car. This is not a claim PitWall
  predicted Antonelli.

Calibration lesson for v0.2 TyreLife fitting: starting compound matters,
and the Hard behaved better than the v0.1 model expected. Recorded
2026-10-31 from the 2026-10-30 replay, no repo files other than this note
changed.

## Pre-race check: Las Vegas, 2026 Las Vegas GP (race Sun 2026-11-22, 09:30 IST)

Las Vegas circuit added to `circuits.py` 2026-11-21 (50 laps, base 95.0 s,
pit loss 20.0 s, SC 33%, VSC 67%, overtake 0.40, deg 0.80; factual parts
from formula1.com 2026 need-to-know, the rest v0.1-scale estimates).
On record before the race (reference pace, pace offset 0.0, 5,000 sims,
seed 42, run 2026-11-21 09:32 IST, while qualifying was still live):
M to S, one stop, pit lap 30, expected P3.6, win 5%, podium 48%,
pit window laps 27-31. Next best M-S lap 28, +0.0 s mean time.
Caveats: qualifying grid was not yet known when this ran, so this is a
reference-pace car, not a named driver; and the briefing's best-stop lap
(29) differs by one lap from the table's recommended stop lap (30),
so quote the table. Score after the race against the actual winning
strategy, as with COTA.

Score, recorded 2026-11-22 after the race (sources: Pit Debrief race
report, Autosport race report, both published 2026-11-22):
Actual winner: Verstappen, from pole, one stop, S to M, stopping under
the lap-19 Safety Car (Perez/Camara collision, SC through lap 25,
restart lap 26). Most leaders started on softs and switched to mediums
under the SC; Antonelli was the exception, starting on mediums and
switching to softs. Final order: Verstappen, Norris, Piastri (from P17),
Antonelli P4, Gasly P5, Colapinto P6, Russell P9 after crashing on lap 48.
- Stop count: right (one stop won).
- Compound order: wrong (S to M won, not M to S). Same miss as COTA,
  where M to H won over the predicted H to S.
- Stop timing: outside the 27-31 window. The lap-19 SC pulled the
  winning stop 8 laps earlier than the window's earliest lap; the SC
  itself was in the model (33% probability), but v0.1 times it uniformly
  at random, so it could not re-optimise the stop lap around an early SC.
- Expected P3.6 vs a P1 win is not a like-for-like score: PitWall was a
  reference-pace car, not the pole car. This is not a claim PitWall
  predicted Verstappen.
- Secondary check, not overread: the one M to S car in the top 10,
  Antonelli, finished P4, close to the P3.6 expectation, after
  challenging for the win on softs and losing pace on the final lap.
Calibration lesson for v0.2 TyreLife fitting: starting compound matters
again, and an early Safety Car, not tyre life, set the winning stop lap
here. Pirelli's pre-race fastest plan was S to M, laps 22-28, which the
SC then pulled forward to lap 19.

## Pre-race check: Qatar, 2026 Qatar GP (race Sun 2026-11-29, 21:30 IST)

Lusail circuit already in `circuits.py` (57 laps, base 84.0 s, pit loss
26.2 s, SC 75%, VSC 50%, max_stint_laps=27; factual parts from
formula1.com). The 27-lap per-set cap is a Pirelli/FIA rule for this
race, so a one-stop is illegal here and the model only generates
two-stop strategies.
On record before the race (reference pace, pace offset 0.0, 5,000 sims,
seed 42, run 2026-11-29 01:00 IST, after qualifying):
S-M-M, two stops, pit laps 16 and 40, expected P5.4, win 0%, podium 10%,
points 100%, mean race time 5041.2 s, bad-day (P90) 5099.2 s.
Pit window for the first stop (S to M): laps 14-19. Next best S-M-M
(16, 36), +0.6 s mean time. Undercut: a fresh M does not repay the
28.6 s stop cost quickly here (needs roughly 327 laps), so track
position and long stints win; SC probability modelled at 75%.
Qualifying grid as context (Sat 2026-11-28, sources: crash.net full
results, the-race.com, racefans.net): pole George Russell (Mercedes)
1:21.695; 2 Antonelli +0.128; 3 Norris; 4 Piastri; 5 Hadjar; 6
Verstappen; 7 Leclerc; 8 Lindblad; 9 Hamilton; 10 Lawson; 11 Bearman;
12 Gasly; 13 Bortoleto; 14 Colapinto; 15 Camara; 16 Hulkenberg;
17 Sainz; 18 Albon; 19 Alonso; 20 Stroll; 21 Bottas; 22 Perez.
One grid penalty: Perez carries a five-place drop from Las Vegas
(collision with Camara), but he qualified last, so it changes nothing.
Caveats: this is a reference-pace car, not a named driver; and the
briefing's best first-stop lap (17) differs by one lap from the table's
recommended first stop lap (16), so quote the table. Score after the
race against the actual winning strategy, as with COTA and Las Vegas.

Score, recorded 2026-11-30 after the race (sources: formula1.com race
report, Pirelli race report, Autosport race report, all published
2026-11-29):
Actual winner: Antonelli, from P2, two stops, M to H to H, first stop
lap 11 under the lap-11 Virtual Safety Car (Lindblad off on lap 1,
debris on track), second stop lap 36, covering Russell's lap-35 stop.
Russell led from pole but lost the win to debris lodged under his car
from lap 2, plus a longer second stop to clear it. Final order:
Antonelli, Russell, Piastri, Verstappen, Norris, Hamilton, Leclerc,
Hadjar, Lawson, Bortoleto. Every finisher two-stopped; the Soft was
never used by anyone, and 18 of 22 started on Medium.
- Stop count: right (two stops won, as the 27-lap per-set cap forced).
- Compound order: wrong (M to H to H won, not S to M to M). Third
  straight race the predicted starting compound lost: COTA M beat H,
  Las Vegas S beat M, here M beat S, and no car even ran a Soft stint.
- Stop timing: outside the 14-19 first-stop window. The lap-11 VSC
  pulled the winning first stop 3 laps earlier than the window's
  earliest lap; the second stop (lap 36) also came 4 laps earlier than
  the predicted lap 40, driven by Russell's debris-clearing stop on
  lap 35. The VSC itself was in the model (75% SC probability), but
  v0.1 times neutralisations uniformly at random, so it could not
  re-optimise the stop laps around an early VSC, same limitation as
  Las Vegas.
- Expected P5.4 vs a P1 win is not a like-for-like score: PitWall was a
  reference-pace car, not the P2 Mercedes. This is not a claim PitWall
  predicted Antonelli.
- Secondary check, not overread: the predicted first stop lap (16) is
  exactly where Leclerc made his first stop, and Norris's second stop
  came on lap 39, one lap from the predicted lap 40, but both were on
  Medium-starting strategies, not the predicted S-M-M.
Calibration lesson for v0.2 TyreLife fitting: starting compound matters
again, and this time the miss was bigger than a wrong order, the Soft
start PitWall picked was a strategy no team ran at all. Pirelli
confirmed after the race that the fastest strategy was two sets of
Hard (M-H-H), the winner's exact plan, and that the Soft was never a
live option on this circuit. The 27-lap cap worked exactly as modelled:
two stops for everyone, and only six stints in the whole race ran to
the full 27 laps, all on Hard.
