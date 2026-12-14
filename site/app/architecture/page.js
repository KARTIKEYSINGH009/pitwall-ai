import summary from "../../public/data/validation_summary.json";
import { Reveal } from "../Widgets";

export const metadata = { title: "Cursira — Architecture and reproduction" };

const STEPS = [
  { n: "01 · STATE", t: "OpenF1 state reconstructor", b: "Gaps, compounds, ages, race control, causal to lap L. Nothing from the future leaks in." },
  { n: "02 · ESTIMATE", t: "1D two-level Kalman filter", b: "Per-car [baseline, degradation] plus field compound pooler, seeded from FP2 and Sprint running." },
  { n: "03 · SIMULATE", t: "22-car traffic simulation", b: "Vectorised Monte Carlo with common random numbers: dirty air, undercuts, safety cars, defender cost." },
  { n: "04 · DECIDE", t: "Two-stage ranker", b: "Deterministic screen, then expected-points ranking of finalist plans. The call ships with its odds." },
];

export default function ArchitecturePage() {
  return (
    <>
      <p className="kicker">07 · Architecture</p>
      <h1 className="display page-title">State. Estimate. Simulate. <em>Decide.</em></h1>
      <p className="lede">
        Online latent-state estimation and stochastic control under sensor
        noise, the same engineering shape as battery state-of-health,
        charging strategy and multi-agent prediction in production vehicles.
      </p>
      <div className="arch-premium">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 90}>
            <div className="arch-card">
              <span className="step num">{s.n}</span>
              <strong>{s.t}</strong>
              <p>{s.b}</p>
              {i < 3 && <span className="arch-arrow">→</span>}
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal>
        <h2 className="page-h2">Fitted physics</h2>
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
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Reproduce it</h2>
        <div className="panel">
          <p className="sub">One command, deterministic seed. 126 tests guard the locked default arm.</p>
          <pre className="code num">PYTHONPATH=src python3 -m pitwall.cli recommend --circuit silverstone --pace-offset 0.3 --sims 2000 --seed 42</pre>
          <pre className="code num">python3 -m unittest discover -s tests</pre>
        </div>
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Contact</h2>
        <div className="auto">
          <div>
            <h3>PITWALL AI</h3>
            <div className="big num">17/26</div>
            <p>Causal 22-car Monte Carlo race strategist with an online
              empirical-Bayes Kalman tyre filter. First live test Bahrain
              GP, 14 Mar 2027.</p>
            <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">
              github.com/KARTIKEYSINGH009/pitwall-ai</a>
          </div>
          <div>
            <h3>KARTIKEY SINGH</h3>
            <div className="big">Automotive AI</div>
            <p>Simulation, estimation and surrogate physics. Built by
              Kartikey Singh.</p>
            <a href="https://linkedin.com/in/kartikeysingh-ks07">
              linkedin.com/in/kartikeysingh-ks07</a>
          </div>
        </div>
      </Reveal>
    </>
  );
}
