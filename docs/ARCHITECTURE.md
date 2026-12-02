# Architecture

```
FastF1 / built-in circuit data          (data layer)
        |
        v
tyre_model.py   lap-time trajectory per strategy (compound offset,
                linear degradation + cliff, warm-up, fuel effect)
        |
        v
strategist.py   candidate generation (1-stop and 2-stop, two-compound
                rule) -> deterministic exact ranking -> shortlist
        |
        v
simulator.py    Monte Carlo over SHARED random futures per finalist:
                lap noise, degradation jitter, pit time noise,
                SC / VSC timing with cheap stops under yellows,
                rivals as total-time distributions
        |
        v
explain.py      plain-English briefing using only simulated numbers:
                pit window, undercut payback laps, traffic risk,
                safety car context, cost of the runner-up plan
        |
        +--> cli.py        (terminal)
        +--> app.py        (Streamlit dashboard)
```

Design choices:
- Common random numbers across finalists, so rankings compare strategies,
  not luck.
- Deterministic shortlist first (fast, exact within the model), Monte Carlo
  only where uncertainty matters.
- Explanations are template-generated from simulator outputs. An LLM layer
  may rephrase later but must never introduce numbers of its own.
