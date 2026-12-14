import Scrubber from "./Scrubber";
import replay from "../public/data/abu_dhabi_2026.json";
import summary from "../public/data/validation_summary.json";

const KPIS = [
  {
    num: "17/26",
    label: "Abu Dhabi strategy score",
    ctx: "Causal replay. v0.1: 15/26.",
  },
  {
    num: "+0.31",
    unit: " s",
    label: "Soft pace RMSE gain",
    ctx: "5 dry races, causal.",
  },
  {
    num: "22 × 5,000",
    label: "Cars × CRN futures",
    ctx: "Traffic simulation per checkpoint.",
  },
  {
    num: "22.0",
    unit: " s",
    label: "Worst checkpoint compute",
    ctx: "Inside one real lap.",
  },
];

const SURVIVED = [
  {
    title: "1D empirical-Bayes Kalman tyre filter",
    body: "Per-car [baseline, degradation] state plus field compound pooler, FP2/Sprint seeded. Soft RMSE gain +0.3065 s, Medium +0.2325 s, overall +0.1920 s at p=0.0005 across 5 dry races.",
  },
  {
    title: "Fitted overtake and defender physics",
    body: "Overtake curve fitted on 344 real 2026 passes, leave-one-race-out validated. Defender cost 0.85 s replacing an assumed 0.25 s. Pressured mistake 4% per lap, 0.80 s loss.",
  },
  {
    title: "Causal validation protocol",
    body: "At checkpoint lap L the model sees laps 1..L only and predicts L+5..L+15 against an identical-baseline v0.1 arm. Bars are committed before each run; misses are published, not tuned away.",
  },
];

export default function Page() {
  const ledger = summary.replay_ledger.rows;
  const pace = summary.pace_benchmark;
  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <h1>CURSIRA</h1>
          <span className="desc">
            Your personal F1 race strategist, powered by PitWall AI.
          </span>
        </div>
        <div className="meta">
          <span>Validated: 2026 season, 5 dry races + Abu Dhabi replay</span>
          <span>Next live test: Bahrain GP, 14 Mar 2027</span>
          <nav>
            <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">GitHub</a>
            <a href="#proof">Proof</a>
            <a href="/playground">Playground</a>
            <a href="#contact">Contact</a>
          </nav>
        </div>
      </header>

      <div className="hero2">
        <div>
          <p className="kicker">Your personal F1 race strategist</p>
          <h2>Who wins?<br />When to pit?<br />Answered live.</h2>
          <p className="one">
            Cursira simulates the rest of the race thousands of times, every
            lap, and gives you the call.
          </p>
          <p className="verbs"><b>WATCH</b> · <b>SIMULATE</b> · <b>CALL</b></p>
          <a className="cta" href="#replay">See it call Abu Dhabi 2026</a>
          <a className="cta pg-cta-alt" href="/playground">Play strategist vs Cursira</a>
        </div>
        <div className="livecard" aria-label="Example live call, Abu Dhabi 2026 lap 35">
          <div className="lc-top"><span>Abu Dhabi 2026 · Lap 35/58</span><span className="live">Win chance</span></div>
          <div className="lc-row"><span className="drv">VER</span><div className="lc-track"><div className="lc-fill" style={{width:"55%"}} /></div><span className="pct">55%</span></div>
          <div className="lc-row"><span className="drv">ANT</span><div className="lc-track"><div className="lc-fill dim" style={{width:"32%"}} /></div><span className="pct">32%</span></div>
          <div className="lc-row"><span className="drv">RUS</span><div className="lc-track"><div className="lc-fill dim" style={{width:"10%"}} /></div><span className="pct">10%</span></div>
          <div className="lc-call"><span className="who">Call · Verstappen</span><span className="what">NO MORE STOPS</span></div>
          <p className="lc-note">Real replay output. Model had seen laps 1–35 only. Verstappen won.</p>
        </div>
      </div>

      <div className="kpis">
        {KPIS.map((k) => (
          <div className="kpi" key={k.label}>
            <div className="kpi-num">{k.num}
              {k.unit && <span className="unit">{k.unit}</span>}</div>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-ctx">{k.ctx}</div>
          </div>
        ))}
      </div>

      <section id="replay">
        <h2>Abu Dhabi 2026 · causal replay console</h2>
        <p className="sub">
          Stepped checkpoint by checkpoint as if live. At every checkpoint
          the model has seen laps 1..L only. Toggle the arm to compare frozen
          v0.1 tyre estimates against the live filter.
        </p>
        <Scrubber data={replay} />
      </section>

      <section id="proof">
        <h2>Verification ledger</h2>
        <p className="sub">
          Abu Dhabi 2026 causal replay, 22 cars, 13 checkpoints, leader and
          Verstappen as focus drivers. Headline leads with the locked default
          arm, 17/26; the Kalman range across alpha arms is 17–19/26.
        </p>
        <div className="panel scroll">
          <table className="ledger">
            <thead><tr><th>Metric</th><th>v0.1 frozen</th><th>1D Kalman filter</th></tr></thead>
            <tbody>
              {ledger.map((r) => (
                <tr key={r.metric}><td>{r.metric}</td><td>{r.v01}</td><td>{r.kalman}</td></tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="versus">
          <div className="alive">
            <h3>Survived the data</h3>
            {SURVIVED.map((s) => (
              <div className="item" key={s.title}>
                <strong>{s.title}</strong><p>{s.body}</p>
              </div>
            ))}
          </div>
          <div className="dead">
            <h3>Killed by the data</h3>
            {summary.killed_experiments.rows.map((r) => (
              <div className="item" key={r.title}>
                <strong>{r.title}</strong><p>{r.evidence}</p>
              </div>
            ))}
          </div>
        </div>

        <h2 style={{ marginTop: 34 }}>Pace benchmark</h2>
        <p className="sub">{pace.protocol}</p>
        <div className="panel scroll">
          <table className="ledger">
            <thead><tr><th>Slice</th><th>n</th><th>RMSE delta vs v0.1 (s, + is better)</th><th>Note</th></tr></thead>
            <tbody>
              {pace.rows.map((r) => (
                <tr key={r.slice}>
                  <td>{r.slice}</td><td className="num">{r.n.toLocaleString()}</td>
                  <td className={`num ${r.rmse_delta_s >= 0 ? "pos" : "neg"}`}>
                    {r.rmse_delta_s >= 0 ? "+" : ""}{r.rmse_delta_s.toFixed(4)}
                  </td>
                  <td>{r.note || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">{pace.coverage_note}</p>
      </section>

      <section>
        <h2>Architecture and fitted physics</h2>
        <div className="arch">
          <div><span className="step">01 · STATE</span>
            <strong>OpenF1 state reconstructor</strong>
            Gaps, compounds, ages, race control, causal to lap L.</div>
          <div><span className="step">02 · ESTIMATE</span>
            <strong>1D two-level Kalman filter</strong>
            Per-car [baseline, degradation] plus field compound pooler, FP2/Sprint seeded.</div>
          <div><span className="step">03 · SIMULATE</span>
            <strong>22-car traffic simulation</strong>
            Vectorised Monte Carlo, common random numbers, dirty air, undercuts, safety cars.</div>
          <div><span className="step">04 · DECIDE</span>
            <strong>Two-stage ranker</strong>
            Deterministic screen, then expected-points ranking of finalist plans.</div>
        </div>
        <div className="panel scroll">
          <table className="ledger">
            <thead><tr><th>Parameter</th><th>Value</th><th>Basis</th></tr></thead>
            <tbody>
              {summary.fitted_parameters.rows.map((r) => (
                <tr key={r.parameter}><td>{r.parameter}</td>
                  <td className="num">{r.value}</td><td>{r.basis}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="limits">
        <h2>Known limits</h2>
        <div className="limits">
          <ul>
            {summary.limits.map((l) => <li key={l.slice(0, 40)}>{l}</li>)}
          </ul>
        </div>
      </section>

      <section id="playground">
        <h2>Playground: you vs the strategist</h2>
        <p className="sub">
          Pick any of 40 real F1 circuits and a driver, build your pit
          strategy before lights out, then race it live against Cursira.
          Its plan is shown before the start and live on the pit wall:
          Race Engineer radio, strategist head-to-head, timing tower,
          safety cars, undercuts. Beat it if you can.
        </p>
        <div className="auto">
          <div>
            <h3>YOUR CALL</h3>
            <div className="big">3 stops</div>
            <p>Plan up to three stops, lap and compound, then override
              live with BOX and pace calls from the command dock.</p>
          </div>
          <div>
            <h3>CURSIRA</h3>
            <div className="big">40 circuits</div>
            <p>Every current F1 track plus historic layouts, real outlines,
              broadcast timing tower, sector colours and DRS.</p>
          </div>
        </div>
        <p style={{ marginTop: 18 }}>
          <a className="cta" href="/playground">Open the Playground</a>
        </p>
      </section>

      <section id="contact">
        <h2>Automotive AI systems</h2>
        <p className="sub">
          PitWall is one half of a deliberate automotive AI specialisation:
          online latent-state estimation and stochastic control under sensor
          noise, paired with physics-informed surrogate modelling.
        </p>
        <div className="auto">
          <div>
            <h3>PITWALL</h3>
            <div className="big">17/26</div>
            <p>Causal 22-car Monte Carlo race strategist with an online
              empirical-Bayes Kalman tyre filter, validated on the 2026
              season. First live test Bahrain GP, 14 Mar 2027.</p>
            <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">
              github.com/KARTIKEYSINGH009/pitwall-ai</a>
          </div>
          <div>
            <h3>AEROSURROGATE</h3>
            <div className="big">R² 0.9168</div>
            <p>Physics-informed drag surrogate over 4,051 car designs,
              pooled spline, SVR and gradient-boosting blend with conformal
              intervals, plus an inverse-design optimiser.</p>
            <a href="https://aerosurrogate.vercel.app/">aerosurrogate.vercel.app</a>
          </div>
        </div>
        <div className="contactbar">
          <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">GitHub</a>
          <a href="https://linkedin.com/in/kartikeysingh-ks07">LinkedIn</a>
          <a href="#proof">Proof</a>
        </div>
      </section>

      <footer>
        <span>Built by Kartikey Singh</span>
        <span>Every number on this page is exported from the repo replay and validation reports.</span>
      </footer>
    </div>
  );
}
