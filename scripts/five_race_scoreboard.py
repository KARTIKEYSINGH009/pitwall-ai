"""five_race_scoreboard.py — PitWall 5-race strategy scoreboard.

Protocol (fixed before running the four non-Abu-Dhabi races; Abu Dhabi
results under the older 13-checkpoint gate already exist, see
validation/FP2_SPRINT_SEEDING.md):

- Races: the five dry 2026 races with complete cached OpenF1 data in
  .openf1_cache (the same five used by the pace harness,
  scripts/alpha_pace_check.py): Singapore 11388, COTA 11396,
  Las Vegas 11420, Qatar 11428, Abu Dhabi 11436. No network fetch is
  expected; every endpoint for these sessions and their seeding
  sessions was cached by earlier work. If a cache file is missing,
  openf1_get will fetch it from OpenF1 (historical data is free).
- Arms, paired on identical checkpoints/egos/seeds: (1) the live-loop
  default since 2026-12-13 — 1D tyre filter + shrinkage alpha +
  FP2/Sprint seeding, causal at each checkpoint; (2) v0.1 frozen tyre
  estimates, empirical alpha, no filter (the pre-filter baseline).
  This pairing is the recruiter-plan requirement
  (validation/GEMINI_RECRUITER_PLAN.md: aggregate ~100+ decisions,
  default arm vs v0.1).
- Circuit config per race from src/pitwall/circuits.py (laps, base lap,
  pit loss, SC/VSC rates, deg factor as kappa) with the v0.1 tyre
  arrays from build_yas_marina_config. For Abu Dhabi this reproduces
  build_yas_marina_config exactly. Qatar's 27-lap max-stint rule
  (circuits.py) is NOT enforced by the live candidate enumeration;
  that is a stated caveat on the Qatar row, not silently patched.
- Checkpoints, uniform rule: every 5 laps from lap 5 to the largest
  multiple of 5 <= n_laps - 3.
- Ego cars: leader, P2, and Verstappen, distinct and running
  (the Abu Dhabi gate used leader + Verstappen; P2 is added here to
  reach ~100+ scored decisions across five races and to score the
  car most likely to be the strategic rival).
- Sims: re-plan 1,500, win probabilities 500, grid step 4,
  12 finalists, seed base 20261206 (same as the Abu Dhabi replay).
- Strategy score: recommended first stop within +/-2 laps of the
  car's actual next stop; recommending no stop when none came (and
  vice versa) scored the same way as the Abu Dhabi gate. Timing hits
  (a stop was still to come) and no-more-stop hits reported apart,
  because the second inflates the headline.
- Winner metrics: actual winner from the OpenF1 position endpoint's
  final classification (actual_final_order in live_loop is NOT used:
  it ranks by cumulative lap time, which puts retired/lapped cars
  first). Favourite checkpoints, first favourite lap, multiclass
  Brier score and winner log-loss over checkpoints.

Lap-data repair (audit list printed and stored in the JSON):
build_live_state reconstructs gaps from cumulative lap durations.
OpenF1 cache rows have gaps that break that outside Abu Dhabi:
missing lap rows (Qatar lap 22 for 8 cars) and NaN durations on
non-final laps (Las Vegas LAW lap 1, a long repair stop). A car
missing ~90 s of cumulative time becomes a false leader. Repairs,
using only timestamp arithmetic, no invented pace:
- NaN duration with a following lap: duration := next lap's
  date_start - this lap's date_start (race start for lap 1, taken
  as the field's common lap-1 date_start).
- Missing lap row between present laps: inserted with duration :=
  (next date_start - prev date_start) - prev duration.
- Final lap with NaN duration (retirement/finish lap): row dropped,
  so the car reads as retired from that lap instead of running with
  a missing ~90 s. Finishers are unaffected at checkpoints before
  the final lap.
Nothing else is altered. The repaired frame feeds both the state
builder and the tyre filter, so both see the same race.

Usage:
  PYTHONPATH=src .venv/bin/python scripts/five_race_scoreboard.py
      [--races singapore,cota,las_vegas,qatar,abu_dhabi]
      [--sims-replan 1500] [--sims-win 500]
      [--out validation/five_race_scoreboard_results.json]

Local only. Nothing pushed or deployed.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from pitwall.circuits import CIRCUITS  # noqa: E402
from pitwall.live_loop import (  # noqa: E402
    actual_next_stop,
    apply_alpha_shrinkage,
    apply_tyre_filter_to_crn,
    build_live_state,
    build_seed_priors,
    build_tyre_filter,
    build_yas_marina_config,
    discover_seeding_sessions,
    fetch_race_data,
    filter_mean_deg_multipliers,
    replan_at_checkpoint,
    tyre_filter_config,
    win_probabilities,
)
from pitwall.traffic_sim_engine import CircuitConfig, generate_crn_tensors  # noqa: E402

# race key -> (display name, session_key, circuits.py key)
RACES = {
    "singapore": ("Singapore", 11388, "singapore"),
    "cota": ("COTA", 11396, "austin"),
    "las_vegas": ("Las Vegas", 11420, "las_vegas"),
    "qatar": ("Qatar", 11428, "lusail"),
    "abu_dhabi": ("Abu Dhabi", 11436, "yas_marina"),
}


def build_circuit_config(circuit_key: str) -> CircuitConfig:
    """circuits.py spec + v0.1 tyre arrays (Yas Marina mapping)."""
    spec = CIRCUITS[circuit_key]
    base = build_yas_marina_config()
    return CircuitConfig(
        name=spec.name,
        n_laps=spec.laps,
        t_base=spec.base_lap,
        pit_loss_green=spec.pit_loss,
        beta_fuel=base.beta_fuel,
        beta_evo=base.beta_evo,
        kappa=spec.deg_factor,
        delta_comp=base.delta_comp.copy(),
        beta1=base.beta1.copy(),
        beta2=base.beta2.copy(),
        a_ref=base.a_ref.copy(),
        sc_per_race=spec.sc_prob,
        vsc_per_race=spec.vsc_prob,
    )


def repair_laps(data) -> list[str]:
    """Repair missing/NaN lap durations in-place; return audit notes."""
    laps = data.laps.copy()
    laps["ds_tmp"] = pd.to_datetime(laps["date_start"], utc=True,
                                 format="ISO8601", errors="coerce")
    audit: list[str] = []
    race_start = laps.loc[laps["lap_number"] == 1, "ds_tmp"].min()
    drop_idx = []
    new_rows = []
    for drv, grp in laps.groupby("driver_number"):
        grp = grp.sort_values("lap_number")
        short = data.drivers.get(int(drv), {}).get("short", str(drv))
        present = {int(r.lap_number): r for r in grp.itertuples()}
        max_lap = max(present)
        # Missing interior lap rows.
        for lap in range(1, max_lap):
            if lap in present:
                continue
            prev, nxt = present.get(lap - 1), present.get(lap + 1)
            if prev is None or nxt is None:
                audit.append(f"{short} lap {lap}: row missing, "
                             "neighbours absent, left missing")
                continue
            dur = ((nxt.ds_tmp - prev.ds_tmp).total_seconds()
                   - float(prev.lap_duration))
            row = {c: np.nan for c in laps.columns}
            row.update({
                "driver_number": drv, "lap_number": lap,
                "lap_duration": dur, "is_pit_out_lap": False,
                "ds_tmp": prev.ds_tmp + pd.Timedelta(
                    seconds=float(prev.lap_duration)),
            })
            new_rows.append(row)
            audit.append(f"{short} lap {lap}: row missing, inserted "
                         f"duration {dur:.3f}s from timestamps")
        # NaN durations.
        for lap, r in present.items():
            if pd.notna(r.lap_duration):
                continue
            nxt = present.get(lap + 1)
            if nxt is not None and pd.notna(nxt.ds_tmp):
                start = r.ds_tmp if pd.notna(r.ds_tmp) else race_start
                dur = (nxt.ds_tmp - start).total_seconds()
                laps.loc[r.Index, "lap_duration"] = dur
                audit.append(f"{short} lap {lap}: NaN duration set to "
                             f"{dur:.3f}s from timestamps")
            elif len(present) > 1:
                drop_idx.append(r.Index)
                audit.append(f"{short} lap {lap}: final lap NaN "
                             "duration, row dropped (retired/finished)")
            else:
                audit.append(f"{short} lap {lap}: only lap, NaN "
                             "duration, row kept (retired lap 1)")
    if new_rows:
        laps = pd.concat([laps, pd.DataFrame(new_rows)],
                         ignore_index=True)
    if drop_idx:
        laps = laps.drop(index=drop_idx)
    laps = laps.drop(columns=["ds_tmp"]).sort_values(
        ["driver_number", "lap_number"]).reset_index(drop=True)
    data.laps = laps
    return audit


def final_order(data) -> list[int]:
    """Final classification from the position endpoint (last row each)."""
    pos = data.position.copy()
    pos["_date"] = pd.to_datetime(pos["date"], utc=True,
                                  format="ISO8601", errors="coerce")
    last = pos.sort_values("_date").groupby("driver_number").tail(1)
    return [int(r.driver_number)
            for r in last.sort_values("position").itertuples()]


def checkpoints_for(n_laps: int) -> list[int]:
    return list(range(5, n_laps - 2, 5))


def run_race(key: str, args, arm: str, data=None, audit=None,
             priors=None) -> dict:
    name, session_key, circuit_key = RACES[key]
    cfg = build_circuit_config(circuit_key)
    if data is None:
        data = fetch_race_data(session_key)
        audit = repair_laps(data)
        priors = build_seed_priors(
            discover_seeding_sessions(session_key))
        print(f"\n=== {name} (session {session_key}, {cfg.n_laps} "
              f"laps) ===")
        print(f"  seeding: {priors.source_sessions if priors else 'none, unseeded fallback'}")
        print(f"  lap repairs: {len(audit)}")
        for note in audit:
            print(f"    {note}")
    order = final_order(data)
    winner = order[0]
    ver = next(num for num, info in data.drivers.items()
               if "VERSTAPPEN" in info["name"].upper())
    cps = checkpoints_for(cfg.n_laps)
    print(f"--- {name} [{arm}] winner {data.drivers[winner]['short']}, "
          f"checkpoints {cps}")

    rows = []
    t0 = time.perf_counter()
    for lap in cps:
        t_ck = time.perf_counter()
        filt = (build_tyre_filter(data, lap, seed=priors)
                if arm == "default" else None)
        cfg_ck = tyre_filter_config(cfg, filt) if filt else cfg
        horizon = max(1, cfg.n_laps - lap)
        state, meta = build_live_state(data, lap, cfg_ck)
        if filt is not None:
            state = apply_alpha_shrinkage(state, filt, data, lap,
                                          meta.sim_order, cfg.t_base)
        egos = []
        for cand in [meta.leader,
                     meta.order[1] if len(meta.order) > 1 else None,
                     ver]:
            if cand is not None and cand not in egos \
                    and cand in meta.sim_order \
                    and cand not in meta.retired:
                egos.append(cand)

        crn = generate_crn_tensors(args.sims_replan, cfg_ck,
                                   seed=args.seed_base + lap,
                                   n_cars=len(meta.sim_order))
        screen_deg = screen_deg_next = None
        if filt is not None:
            crn = apply_tyre_filter_to_crn(
                crn, filt, meta.sim_order, state,
                seed=args.seed_base + 500000 + lap, horizon_laps=horizon)
            screen_deg, screen_deg_next = filter_mean_deg_multipliers(
                filt, meta.sim_order, state, horizon_laps=horizon)
        scores = {}
        plans = {}
        for driver in egos:
            ego_id = meta.sim_order.index(driver)
            res = replan_at_checkpoint(
                ego_id, state, cfg_ck, crn, step=args.step,
                n_finalists=args.finalists,
                screen_deg_mult=screen_deg,
                screen_deg_mult_next=screen_deg_next)
            opt = res.get("optimal")
            rec = (int(opt["plan"].pit_laps[0])
                   if opt is not None and opt["plan"].pit_laps else None)
            plans[driver] = (opt["plan"].label if opt is not None
                             else None)
            actual = actual_next_stop(data, driver, lap)
            hit = (rec is None and actual is None) or (
                rec is not None and actual is not None
                and abs(rec - actual) <= 2)
            scores[driver] = {
                "recommended_first_stop": rec,
                "actual_next_stop": actual,
                "hit": bool(hit),
                "timing_call": actual is not None,
            }

        crn_win = generate_crn_tensors(args.sims_win, cfg_ck,
                                       seed=args.seed_base + 1000 + lap,
                                       n_cars=len(meta.sim_order))
        if filt is not None:
            crn_win = apply_tyre_filter_to_crn(
                crn_win, filt, meta.sim_order, state,
                seed=args.seed_base + 501000 + lap, horizon_laps=horizon)
        wp = win_probabilities(state, cfg_ck, crn_win)
        wp_by_driver = {meta.sim_order[r["sim_id"]]: r["p_win"]
                        for r in wp}
        favourite = max(wp_by_driver, key=wp_by_driver.get)
        p_winner = float(wp_by_driver.get(winner, 0.0))
        brier = float(sum((p - (1.0 if d == winner else 0.0)) ** 2
                          for d, p in wp_by_driver.items()))
        ck_s = time.perf_counter() - t_ck
        rows.append({
            "lap": lap,
            "leader": meta.leader,
            "egos": egos,
            "plans": {str(k): v for k, v in plans.items()},
            "strategy_scores": {str(k): v for k, v in scores.items()},
            "favourite": favourite,
            "p_winner": round(p_winner, 4),
            "p_verstappen": round(float(wp_by_driver.get(ver, 0.0)), 4),
            "win_prob_sum": round(float(sum(wp_by_driver.values())), 4),
            "brier": round(brier, 4),
            "checkpoint_seconds": round(ck_s, 1),
        })
        score_str = "; ".join(
            f"{data.drivers[d]['short']} rec {s['recommended_first_stop']} "
            f"vs actual {s['actual_next_stop']} "
            f"{'HIT' if s['hit'] else 'MISS'}"
            for d, s in scores.items())
        print(f"  lap {lap}: leader {data.drivers[meta.leader]['short']}, "
              f"fav {data.drivers[favourite]['short']} "
              f"({100 * wp_by_driver[favourite]:.0f}%), "
              f"winner {data.drivers[winner]['short']} "
              f"{100 * p_winner:.0f}% | {score_str} | {ck_s:.1f}s")

    calls = [s for r in rows for s in r["strategy_scores"].values()]
    timing = [s for s in calls if s["timing_call"]]
    nostop = [s for s in calls if not s["timing_call"]]
    ver_calls = [s for r in rows
                 for d, s in r["strategy_scores"].items()
                 if int(d) == ver]
    fav_laps = [r["lap"] for r in rows if r["favourite"] == winner]
    summary = {
        "arm": arm,
        "race": name,
        "session_key": session_key,
        "circuit": cfg.name,
        "n_laps": cfg.n_laps,
        "winner": winner,
        "winner_short": data.drivers[winner]["short"],
        "final_top5": [data.drivers[d]["short"] for d in order[:5]],
        "seeding_sessions": (priors.source_sessions if priors else []),
        "lap_repairs": audit,
        "checkpoints": cps,
        "strategy_hits": sum(s["hit"] for s in calls),
        "strategy_calls": len(calls),
        "timing_hits": sum(s["hit"] for s in timing),
        "timing_calls": len(timing),
        "nostop_hits": sum(s["hit"] for s in nostop),
        "nostop_calls": len(nostop),
        "verstappen_hits": sum(s["hit"] for s in ver_calls),
        "verstappen_calls": len(ver_calls),
        "winner_favourite_checkpoints": len(fav_laps),
        "winner_first_favourite_lap": fav_laps[0] if fav_laps else None,
        "winner_p_final_checkpoint": rows[-1]["p_winner"],
        "mean_brier": round(float(np.mean([r["brier"] for r in rows])), 4),
        "mean_winner_logloss": round(float(np.mean(
            [-math.log(max(r["p_winner"], 1e-4)) for r in rows])), 4),
        "max_checkpoint_seconds": max(r["checkpoint_seconds"]
                                      for r in rows),
        "total_seconds": round(time.perf_counter() - t0, 1),
        "rows": rows,
    }
    print(f"  -> strategy {summary['strategy_hits']}/"
          f"{summary['strategy_calls']} "
          f"(timing {summary['timing_hits']}/{summary['timing_calls']}, "
          f"no-stop {summary['nostop_hits']}/{summary['nostop_calls']}), "
          f"VER {summary['verstappen_hits']}/{summary['verstappen_calls']}, "
          f"winner favourite {len(fav_laps)}/{len(rows)} checkpoints, "
          f"Brier {summary['mean_brier']}")
    return summary


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--races", default=",".join(RACES),
                    help="comma-separated race keys")
    ap.add_argument("--sims-replan", type=int, default=1500)
    ap.add_argument("--sims-win", type=int, default=500)
    ap.add_argument("--step", type=int, default=4)
    ap.add_argument("--finalists", type=int, default=12)
    ap.add_argument("--seed-base", type=int, default=20261206)
    ap.add_argument("--out",
                    default="validation/five_race_scoreboard_results.json")
    args = ap.parse_args()

    keys = [k.strip() for k in args.races.split(",") if k.strip()]
    unknown = [k for k in keys if k not in RACES]
    if unknown:
        ap.error(f"unknown races {unknown}; choose from {list(RACES)}")

    summaries = []
    for k in keys:
        data = fetch_race_data(RACES[k][1])
        audit = repair_laps(data)
        priors = build_seed_priors(discover_seeding_sessions(RACES[k][1]))
        print(f"\n=== {RACES[k][0]} (session {RACES[k][1]}) ===")
        print(f"  seeding: {priors.source_sessions if priors else 'none, unseeded fallback'}")
        print(f"  lap repairs: {len(audit)}")
        for note in audit:
            print(f"    {note}")
        for arm in ("default", "v01"):
            summaries.append(run_race(k, args, arm, data=data,
                                      audit=audit, priors=priors))
    totals = {}
    for arm in ("default", "v01"):
        ss = [s for s in summaries if s["arm"] == arm]
        totals[arm] = {
            "strategy_hits": sum(s["strategy_hits"] for s in ss),
            "strategy_calls": sum(s["strategy_calls"] for s in ss),
            "timing_hits": sum(s["timing_hits"] for s in ss),
            "timing_calls": sum(s["timing_calls"] for s in ss),
            "nostop_hits": sum(s["nostop_hits"] for s in ss),
            "nostop_calls": sum(s["nostop_calls"] for s in ss),
            "verstappen_hits": sum(s["verstappen_hits"] for s in ss),
            "verstappen_calls": sum(s["verstappen_calls"] for s in ss),
            "winner_favourite_checkpoints": sum(
                s["winner_favourite_checkpoints"] for s in ss),
            "checkpoints": sum(len(s["checkpoints"]) for s in ss),
            "mean_brier": round(float(np.mean(
                [r["brier"] for s in ss for r in s["rows"]])), 4),
            "mean_winner_logloss": round(float(np.mean(
                [-math.log(max(r["p_winner"], 1e-4))
                 for s in ss for r in s["rows"]])), 4),
        }
    print("\n=== SCOREBOARD ===")
    for s in summaries:
        print(f"{s['race']} [{s['arm']}]: strategy "
              f"{s['strategy_hits']}/{s['strategy_calls']} (timing "
              f"{s['timing_hits']}/{s['timing_calls']}, no-stop "
              f"{s['nostop_hits']}/{s['nostop_calls']}), winner fav "
              f"{s['winner_favourite_checkpoints']}/"
              f"{len(s['checkpoints'])}, Brier {s['mean_brier']}")
    for arm, t in totals.items():
        print(f"TOTAL [{arm}]: strategy {t['strategy_hits']}/"
              f"{t['strategy_calls']} (timing {t['timing_hits']}/"
              f"{t['timing_calls']}, no-stop {t['nostop_hits']}/"
              f"{t['nostop_calls']}), VER {t['verstappen_hits']}/"
              f"{t['verstappen_calls']}, winner favourite "
              f"{t['winner_favourite_checkpoints']}/"
              f"{t['checkpoints']} checkpoints, Brier "
              f"{t['mean_brier']}, logloss {t['mean_winner_logloss']}")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({
        "protocol": {
            "arms": "default = 1d_filter+alpha_shrinkage+seeded "
                    "(live-loop default); v01 = frozen v0.1 tyres, "
                    "empirical alpha; paired checkpoints/egos/seeds",
            "checkpoints": "every 5 laps, 5..largest multiple of 5 "
                           "<= n_laps-3",
            "egos": "leader, P2, Verstappen; distinct and running",
            "sims_replan": args.sims_replan,
            "sims_win": args.sims_win,
            "grid_step": args.step,
            "finalists": args.finalists,
            "seed_base": args.seed_base,
            "strategy_score": "recommended first stop within +/-2 "
                              "laps of actual next stop",
        },
        "totals": totals,
        "races": summaries,
    }, indent=1))
    print(f"Results written to {out}")


if __name__ == "__main__":
    main()
