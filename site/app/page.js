import Scrubber from "./Scrubber";
import replay from "../public/data/abu_dhabi_2026.json";
import summary from "../public/data/validation_summary.json";

const KPIS = [
  {
    num: "17/26",
    label: "Abu Dhabi strategy score",
    ctx: "Default Kalman arm, causal replay. Frozen v0.1 tyres: 15/26.",
  },
  {
    num: "+0.31",
    unit: " s",
    label: "Soft pace RMSE gain",
    ctx: "Causal forecast, 5 dry races, vs identical-baseline v0.1.",
  },
  {
    num: "22 × 5,000",
    label: "Cars × CRN futures",
    ctx: "Common-random-number traffic simulation. Replay checkpoints ran 1,500 plan sims + 500 win sims.",
  },
  {
    num: "22.0",
    unit: " s",
    label: "Worst checkpoint compute",
    ctx: "Full 22-car re-plan inside a real ~90 s lap, seeded arm.",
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
            <a href="#contact">Contact</a>
          </nav>
        </div>
      </header>

      <div className="hero">
        <p className="kicker">What is Cursira?</p>
        <h2>Know who can win, and when to pit, before it happens.</h2>
        <p className="lede">
          In Formula 1, races are won on the pit wall as much as on track:
          pit one lap too early or too late and the win is gone.{" "}
          <strong>Cursira is a personal race strategist</strong> that watches
          a live race and answers the two questions every team asks each lap:{" "}
          <strong>who can still win, and should we pit now or stay out?</strong>{" "}
          It is open source, and every number below is measured on real 2026
          races, with the misses published too.
        </p>
        <div className="steps">
          <div>
            <span className="n">STEP 1 · WATCH</span>
            <strong>Reads the race live</strong>
            <p>
              Gaps, tyre ages and lap times for all 22 cars. A learning
              filter estimates how fast each tyre is wearing out, lap by lap,
              from timing data alone.
            </p>
          </div>
          <div>
            <span className="n">STEP 2 · SIMULATE</span>
            <strong>Plays out thousands of futures</strong>
            <p>
              The rest of the race is simulated thousands of times, with
              traffic, overtakes and safety cars. Win chances come from how
              often each driver wins those futures, not from a guess.
            </p>
          </div>
          <div>
            <span className="n">STEP 3 · CALL</span>
            <strong>Gives you the call</strong>
            <p>
              Box now or stay out, the points difference between the two, and
              where the car rejoins. The same call a strategist makes on the
              pit wall, explained in numbers.
            </p>
          </div>
        </div>
        <div className="cta-row">
          <a className="cta" href="#replay">See it call Abu Dhabi 2026</a>
          <span className="who-for">
            Built for fans who want the strategy explained, sim racers, junior
            teams, and anyone hiring for automotive AI. First live test:
            Bahrain GP, 14 Mar 2027.
          </span>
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
