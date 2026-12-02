"""PitWall AI dashboard (Streamlit).

Run:  streamlit run app.py
Deploys as-is on Streamlit Cloud / Hugging Face Spaces.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

import pandas as pd
import streamlit as st

from pitwall.circuits import CIRCUITS, get_circuit
from pitwall.explain import explain
from pitwall.strategist import recommend

st.set_page_config(page_title="PitWall AI", layout="wide")
st.title("PitWall AI: Monte Carlo Race Strategist")
st.caption(
    "Open, explainable strategy recommendations from thousands of simulated races. "
    "Public-data model, not a team system. See README for limits."
)

with st.sidebar:
    key = st.selectbox("Circuit", sorted(CIRCUITS), index=sorted(CIRCUITS).index("silverstone"))
    pace = st.slider("Car pace offset (s/lap, negative = faster)", -1.5, 2.5, 0.3, 0.05)
    start = st.selectbox("Start compound", ["Any", "S", "M", "H"])
    sims = st.select_slider("Simulations per finalist", [500, 1000, 2000, 5000], value=2000)
    run = st.button("Run Monte Carlo", type="primary")

if run:
    circuit = get_circuit(key)
    with st.spinner(f"Simulating {sims:,} races per finalist..."):
        results = recommend(circuit, pace_offset=pace,
                            start_compound=None if start == "Any" else start,
                            n_sims=sims)
    df = pd.DataFrame([
        {
            "Strategy": r.strategy.label(),
            "Mean position": round(r.mean_position, 2),
            "Win %": round(r.win_prob * 100, 1),
            "Podium %": round(r.podium_prob * 100, 1),
            "Points %": round(r.points_prob * 100, 1),
            "Mean time (s)": round(r.mean_time, 1),
            "P90 time (s)": round(r.p90_time, 1),
            "Traffic risk": r.traffic_risk,
        } for r in results
    ])
    st.dataframe(df, use_container_width=True)
    st.subheader("Race engineer briefing")
    st.text(explain(results[0], results[1] if len(results) > 1 else None, circuit, pace, sims))
else:
    st.info("Pick a circuit and run the Monte Carlo simulation.")
