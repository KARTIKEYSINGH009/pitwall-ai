import summary from "../../public/data/validation_summary.json";
import { Counter, Reveal } from "../Widgets";

export const metadata = { title: "Cursira — Validation ledger" };

// Source: validation/FIVE_RACE_SCOREBOARD.md (2026-12-14).
// Paired arms, identical checkpoints, egos and seeds, 126 strategy calls.
const RACES = [
  { race: "Singapore", winner: "VER", def: [10, 22], v01: [12, 22], defBrier: 0.418, v01Brier: 0.310 },
  { race: "COTA", winner: "ANT", def: [18, 26], v01: [17, 26], defBrier: 0.223, v01Brier: 0.246 },
  { race: "Las Vegas", winner: "VER", def: [11, 18], v01: [16, 18], defBrier: 1.101, v01Brier: 0.640 },
  { race: "Qatar", winner: "ANT", def: [15, 30], v01: [15, 30], defBrier: 0.407, v01Brier: 0.638 },
  { race: "Abu Dhabi", winner: "VER", def: [20, 30], v01: [18, 30], defBrier: 0.866, v01Brier: 0.676 },
];

const pct = ([hit, total]) => Math.round((hit / total) * 100);

export default function ValidationPage() {
  const ledger = summary.replay_ledger.rows;
  const pace = summary.pace_benchmark;
  const limits = [
    "Five races, 126 paired strategy calls: the seeded shrinkage default scores 74/126 against frozen v0.1 at 78/126. The 4-call gap is inside noise, and there is no five-race evidence the default arm is better. Keeping it as default is a judgement call against this evidence, not a measured win.",
    "Stop timing is weak in both arms, about one call in three (default 24/70, v0.1 26/70). The headline rate is carried by no-stop calls (50/56 and 52/56), so the timing split travels with every claim.",
    ...summary.limits.filter((l) => !l.startsWith("One replay race")),
  ];
  return (
    <>
      <p className="kicker">04 · Validation</p>
      <h1 className="display page-title">Proof, <em>with the misses kept.</em></h1>
      <p className="lede">
        Five dry 2026 races, 126 paired strategy calls, identical checkpoints
        for both arms. The seeded shrinkage default scores 74/126 against
        frozen v0.1 at 78/126. The gap is inside noise, win-probability
        quality favours v0.1, and the Abu Dhabi-only 17/26 does not
        generalise. That is the headline, not the flattering subset.
      </p>

      <div className="score-strip">
        <Reveal><div className="score-card">
          <span className="label">Seeded shrinkage default, 5 races</span>
          <div className="score-big num"><Counter to={74} />/126</div>
          <p>58.7% of strategy calls hit. Timing 24/70, no-stop 50/56.</p>
        </div></Reveal>
        <Reveal delay={90}><div className="score-card muted-card">
          <span className="label">Frozen v0.1 baseline, 5 races</span>
          <div className="score-big num"><Counter to={78} />/126</div>
          <p>61.9% on the identical protocol. Timing 26/70, no-stop 52/56.</p>
        </div></Reveal>
        <Reveal delay={180}><div className="score-card">
          <span className="label">Win-probability Brier, lower is better</span>
          <div className="score-big num"><Counter to={0.595} decimals={3} /></div>
          <p>Default arm, against 0.499 for v0.1. Probability quality also leans v0.1.</p>
        </div></Reveal>
      </div>

      <Reveal>
        <h2 className="page-h2">Five-race scoreboard</h2>
        <p className="sub">
          Singapore, COTA, Las Vegas, Qatar, Abu Dhabi. Strategy hit means the
          recommended first stop landed within two laps of the actual next
          stop, or both arms correctly called no more stops. Las Vegas is the
          main damage: the default priced Antonelli favourite through lap 30
          while Verstappen led and won.
        </p>
        <div className="panel">
          {RACES.map((r) => (
            <div key={r.race}>
              <div className="pace-row">
                <span className="pace-name">{r.race}</span>
                <div className="pace-track">
                  <span className="pace-fill pos-fill" style={{ width: `${pct(r.def)}%` }} />
                </div>
                <span className="num">default {r.def[0]}/{r.def[1]}</span>
                <span className="note">winner {r.winner} · Brier {r.defBrier.toFixed(3)}</span>
              </div>
              <div className="pace-row">
                <span className="pace-name" />
                <div className="pace-track">
                  <span className="pace-fill" style={{ width: `${pct(r.v01)}%`, background: "var(--strong)" }} />
                </div>
                <span className="num">v0.1 {r.v01[0]}/{r.v01[1]}</span>
                <span className="note">Brier {r.v01Brier.toFixed(3)}</span>
              </div>
            </div>
          ))}
          <p className="note">
            Paired calls: both hit 68, both miss 42, default only 6, v0.1 only
            10. Winner favourite at 28/51 checkpoints for the default, 30/51
            for v0.1. Full protocol and per-checkpoint rows:
            validation/FIVE_RACE_SCOREBOARD.md in the repository.
          </p>
        </div>
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Abu Dhabi single-race gate</h2>
        <p className="sub">
          The original gate, 13 checkpoints, leader and Verstappen only:
          seeded shrinkage 17/26 against v0.1 15/26. Kept on record, and
          explicitly not the headline. Five races say it does not generalise.
          90% interval coverage is 82.08% against an 83–95% bar, a documented
          miss accepted as a trade-off.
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
          <ul>{limits.map((l) => <li key={l.slice(0, 40)}>{l}</li>)}</ul>
        </div>
      </Reveal>
    </>
  );
}
