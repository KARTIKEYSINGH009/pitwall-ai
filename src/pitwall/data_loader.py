"""Optional FastF1 integration.

The core strategist runs on documented model parameters so it works
offline and in CI. When FastF1 is installed and a session is cached or
downloadable, this loader estimates real inputs from a real race:
  * a driver's median clean green-flag lap (base pace reference),
  * observed pit lane loss from pit in/out laps vs the driver's median.

FastF1: https://docs.fastf1.dev  (timing/telemetry 2018+, results 1950+
via the Jolpica-F1 Ergast-compatible API). FastF1 is unofficial and not
associated with the Formula 1 companies.

Limits: public data has no fuel load, tyre temperatures or power-unit
modes, so these estimates are references, not team-grade measurements.
"""
from __future__ import annotations


def estimate_from_fastf1(year: int, grand_prix: str, driver: str) -> dict:
    try:
        import fastf1
    except ImportError as exc:
        raise RuntimeError(
            "FastF1 is not installed. Run: pip install fastf1 "
            "(the core strategist works without it)."
        ) from exc

    fastf1.Cache.enable_cache("fastf1_cache")
    session = fastf1.get_session(year, grand_prix, "R")
    session.load(laps=True, telemetry=False, weather=False)

    laps = session.laps.pick_drivers(driver)
    clean = laps.pick_wo_box().pick_track_status("1")  # green flag, no pit laps
    median_lap = float(clean["LapTime"].dt.total_seconds().median())

    pit_laps = laps.pick_box_laps()
    pit_time_loss = None
    if len(pit_laps):
        # Rough pit loss: slowest pit in/out lap time minus the median lap.
        slowest = float(pit_laps["LapTime"].dt.total_seconds().max())
        pit_time_loss = round(slowest - median_lap, 1)

    return {
        "year": year,
        "grand_prix": grand_prix,
        "driver": driver.upper(),
        "median_clean_lap_s": round(median_lap, 3),
        "rough_pit_loss_s": pit_time_loss,
        "note": "Reference estimates from public timing only. See module docstring.",
    }
