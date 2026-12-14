import summary from "../../public/data/validation_summary.json";
import { Counter, Reveal } from "../Widgets";

export const metadata = { title: "Cursira — Validation ledger" };

export default function ValidationPage() {
  const ledger = summary.replay_ledger.rows;
  const pace = summary.pace_benchmark;
  return (
    <>
      <p className="kicker">04 · Validation</p>
      <h1 className="display page-title">Proof, <em>with the misses kept.</em></h1>
      <p className="lede">
        Abu Dhabi 2026 causal replay, 22 cars, 13 checkpoints. Headline leads
        with the locked default arm, seeded shrinkage at 17/26 against
        frozen v0.1 at 15/26. Bars are committed before each run.
      </p>

      <div className="score-strip">
        <Reveal><div className="score-card">
          <span className="label">Seeded shrinkage default</span>
          <div className="score-big num"><Counter to={17} />/26</div>
          <p>Strategy calls hit, causal replay.</p>
        </div></Reveal>
        <Reveal delay={90}><div className="score-card muted-card">
          <span className="label">Frozen v0.1 baseline</span>
          <div className="score-big num"><Counter to={15} />/26</div>
          <p>Identical protocol, no online filter.</p>
        </div></Reveal>
        <Reveal delay={180}><div className="score-card">
          <span className="label">90% interval coverage</span>
          <div className="score-big num"><Counter to={82.08} decimals={2} suffix="%" /></div>
          <p>Against an 83–95% bar. A documented miss, accepted as a trade-off.</p>
        </div></Reveal>
      </div>

      <Reveal>
        <h2 className="page-h2">Verification ledger</h2>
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
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Pace benchmark</h2>
        <p className="sub">{pace.protocol}</p>
        <div className="panel">
          {pace.rows.map((r) => (
            <div className="pace-row" key={r.slice}>
              <span className="pace-name">{r.slice}</span>
              <div className="pace-track">
                <span className={r.rmse_delta_s >= 0 ? "pace-fill pos-fill" : "pace-fill neg-fill"}
                  style={{ width: `${Math.min(100, Math.abs(r.rmse_delta_s) / 0.32 * 100)}%` }} />
              </div>
              <span className={`num ${r.rmse_delta_s >= 0 ? "pos" : "neg"}`}>
                {r.rmse_delta_s >= 0 ? "+" : ""}{r.rmse_delta_s.toFixed(4)} s
              </span>
              <span className="note">n={r.n.toLocaleString()}{r.note ? ` · ${r.note}` : ""}</span>
            </div>
          ))}
          <p className="note">{pace.coverage_note}</p>
        </div>
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Known limits</h2>
        <div className="limits">
          <ul>{summary.limits.map((l) => <li key={l.slice(0, 40)}>{l}</li>)}</ul>
        </div>
      </Reveal>
    </>
  );
}
