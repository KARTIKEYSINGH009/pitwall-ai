"use client";
import { useEffect, useMemo, useRef, useState } from "react";

const pct = (p) => `${Math.round(p * 100)}%`;
const SERIES = ["ANT", "PIA", "VER", "NOR", "RUS"];
// Restrained distinct palette, lines labelled directly. Team-flavoured
// where unambiguous (Mercedes teal, McLaren orange, Red Bull yellow);
// teammates separated by dash pattern, not by invented colours.
const STYLE = {
  ANT: { color: "#27d3c4", dash: "" },
  RUS: { color: "#27d3c4", dash: "5 4" },
  PIA: { color: "#ff8000", dash: "" },
  NOR: { color: "#ff8000", dash: "5 4" },
  VER: { color: "#ffd60a", dash: "" },
};
// Turning points verified from exported data by the exporter asserts:
// lap 30 both focus calls hit in the Kalman arm (leader misses in v0.1);
// lap 35 Verstappen first favourite in the default arm; lap 55 known limit.
const PRESETS = [
  { lap: 30, label: "both calls hit" },
  { lap: 35, label: "winner first favourite" },
  { lap: 55, label: "known calibration limit" },
];

export default function Scrubber({ data }) {
  const [arm, setArm] = useState("kalman");
  const [idx, setIdx] = useState(12);
  const [playing, setPlaying] = useState(false);
  const timer = useRef(null);
  const cps = data.arms[arm].checkpoints;
  const cp = cps[idx];

  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(
      () => setIdx((i) => (i >= cps.length - 1 ? 0 : i + 1)), 1400);
    return () => clearInterval(timer.current);
  }, [playing, cps.length]);

  const series = useMemo(() => SERIES.map((drv) => ({
    drv,
    pts: cps.slice(0, idx + 1).map((c) => ({
      lap: c.lap,
      p: (c.odds.find((o) => o.driver === drv) || {}).p_win || 0,
    })),
  })), [cps, idx]);

  const W = 560, H = 220, L = 40, R = 46, T = 14, B = 26;
  const x = (lap) => L + ((lap - 3) / 52) * (W - L - R);
  const y = (p) => T + (1 - p) * (H - T - B);
  const focus = new Set(cp.calls.map((c) => c.driver));
  // End labels nudged apart so close lines stay readable.
  const endLabels = series
    .map((s) => ({ drv: s.drv, p: s.pts[s.pts.length - 1].p }))
    .filter((s) => s.p > 0.02)
    .sort((a, b) => y(a.p) - y(b.p));
  if (endLabels.length) endLabels[0].ly = y(endLabels[0].p) + 4;
  for (let i = 1; i < endLabels.length; i++) {
    const minY = endLabels[i - 1].ly + 14;
    endLabels[i].ly = Math.max(y(endLabels[i].p) + 4, minY);
  }
  const labelY = Object.fromEntries(endLabels.map((s) => [s.drv, s.ly]));
  const planLabel = (plan) =>
    plan && /^0-stop [SMH]$/.test(plan) ? "run to the flag on current tyre" : plan;
  // Catmull-Rom to bezier: smooth curve through the same checkpoint points.
  const smoothPath = (pts) => {
    const P = pts.map((pt) => [x(pt.lap), y(pt.p)]);
    if (P.length < 3) return "M" + P.map((q) => q.join(",")).join(" L");
    let d = `M${P[0][0]},${P[0][1]}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1],
        p3 = P[Math.min(P.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
    }
    return d;
  };

  return (
    <div>
      <div className="label">
        Causal replay · Abu Dhabi GP 2026 · model sees laps 1..L only
      </div>
      <div className="controls">
        <span className="lapread">Lap {cp.lap}<span className="note"> / 58</span></span>
        <button onClick={() => setIdx(Math.max(0, idx - 1))}>Prev</button>
        <button onClick={() => setPlaying(!playing)} aria-pressed={playing}>
          {playing ? "Pause" : "Play"}
        </button>
        <button onClick={() => setIdx(Math.min(cps.length - 1, idx + 1))}>Next</button>
        <input type="range" min="0" max={cps.length - 1} step="1" value={idx}
          aria-label="Checkpoint lap"
          onChange={(e) => setIdx(Number(e.target.value))} />
        <button aria-pressed={arm === "v01"} onClick={() => setArm("v01")}>
          v0.1 frozen tyres
        </button>
        <button aria-pressed={arm === "kalman"} onClick={() => setArm("kalman")}>
          1D Kalman filter
        </button>
      </div>
      <div className="presets">
        {PRESETS.map((p) => (
          <button key={p.lap}
            aria-pressed={cp.lap === p.lap}
            onClick={() => setIdx(cps.findIndex((c) => c.lap === p.lap))}>
            <span className="mono">L{p.lap}</span> {p.label}
          </button>
        ))}
        <span className="note" style={{ alignSelf: "center" }}>
          {data.arms[arm].label}. Strategy {data.arms[arm].strategy_hits}/
          {data.arms[arm].strategy_calls} in this arm. Favourite at lap{" "}
          {cp.lap}: <strong style={{ color: "#e6eaf0" }}>{cp.favourite}</strong>.
        </span>
      </div>

      <div className="console">
        <div>
          <h3 className="label">Timing tower · lap {cp.lap}</h3>
          <div className="scroll">
            <table className="tower">
              <thead><tr>
                <th>Pos</th><th>Driver</th><th>Tyre</th><th>Gap</th>
                <th>Win</th><th>Call</th>
              </tr></thead>
              <tbody key={`${arm}-${cp.lap}`} className="tower-body">
                {cp.tower.map((t) => (
                  <tr key={t.driver}
                    className={`${focus.has(t.driver) ? "focus" : ""} ${t.retired ? "retired" : ""}`}>
                    <td>{t.pos}</td>
                    <td><span className="drv">{t.driver}</span>{" "}
                      <span className="team">{t.team}</span></td>
                    <td><span className={`comp comp-${t.compound}`}>{t.compound}</span>{" "}
                      {t.tyre_age}L</td>
                    <td>{t.retired ? "RET" : t.gap_s > 0 ? `+${t.gap_s.toFixed(1)}` : "leader"}</td>
                    <td>{pct(t.p_win)}</td>
                    <td>{t.call || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">
            Calls are computed for the focus drivers only, race leader and
            Verstappen. A dash means not computed, never invented.
          </p>
        </div>

        <div>
          <h3 className="label">Win probability to lap {cp.lap}</h3>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
            aria-label="Win probability evolution chart">
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <g key={p}>
                <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="#232a34" />
                <text x={L - 6} y={y(p) + 4} fontSize="11" textAnchor="end" fill="#7d8a99">
                  {Math.round(p * 100)}%
                </text>
              </g>
            ))}
            {cp.lap >= 55 && (
              <g>
                <line x1={x(55)} x2={x(55)} y1={T} y2={H - B}
                  stroke="#ffb340" strokeDasharray="3 3" />
                <text x={x(55) - 5} y={T + 10} fontSize="10.5" textAnchor="end" fill="#ffb340">
                  L55 known limit
                </text>
              </g>
            )}
            {series.map((s) => (
              <g key={s.drv}>
                <path className="series-line" fill="none" stroke={STYLE[s.drv].color}
                  strokeDasharray={STYLE[s.drv].dash}
                  strokeLinecap="round" strokeLinejoin="round"
                  strokeWidth={s.drv === "VER" ? 2.6 : 1.7}
                  d={smoothPath(s.pts)} />
                <circle className="series-dot" cx={x(cp.lap)}
                  cy={y(s.pts[s.pts.length - 1].p)} r="3.2"
                  fill={STYLE[s.drv].color} />
                {labelY[s.drv] !== undefined && (
                  <text x={x(cp.lap) + 6} y={labelY[s.drv]}
                    fontSize="11.5" fontWeight="700" fill={STYLE[s.drv].color}>
                    {s.drv}
                  </text>
                )}
              </g>
            ))}
            <text x={L} y={H - 6} fontSize="11" fill="#7d8a99">lap 3</text>
            <text x={W - R} y={H - 6} fontSize="11" textAnchor="end" fill="#7d8a99">lap 55</text>
          </svg>
          {cp.odds.slice(0, 5).map((o) => (
            <div className="oddsbar" key={o.driver}>
              <span className="mono" style={{ fontWeight: 700 }}>{o.driver}</span>
              <div className="track">
                <div className="fill" style={{
                  width: `${o.p_win * 100}%`,
                  background: (STYLE[o.driver] || {}).color || "#e6eaf0",
                }} />
              </div>
              <span className="num">{pct(o.p_win)} win</span>
            </div>
          ))}

          <div className="cards" key={`cards-${arm}-${cp.lap}`}>
            {cp.calls.map((c) => (
              <div className="card" key={c.driver}>
                <div className="who">
                  <span className="drv">{c.driver}</span>
                  <span className="note">{c.name} · P{c.pos}
                    {c.gap_s > 0 ? ` · +${c.gap_s.toFixed(1)}s` : " · leader"}</span>
                  <span className={`comp comp-${c.compound}`}>{c.compound}</span>
                  <span className="num note">{c.tyre_age} laps</span>
                </div>
                <div className="call">{c.call}</div>
                <div className="note">{planLabel(c.plan)}</div>
                <dl>
                  <dt>Box-now ΔE[pts]</dt>
                  <dd className={c.box_now_delta_pts >= 0 ? "pos" : "neg"}>
                    {c.box_now_delta_pts >= 0 ? "+" : ""}
                    {c.box_now_delta_pts.toFixed(2)}
                  </dd>
                  <dt>Rejoin if box</dt>
                  <dd>{c.rejoin
                    ? `P${c.rejoin.median_pos} · ${c.rejoin.median_gap_s.toFixed(1)}s behind`
                    : "—"}</dd>
                  <dt>Actual next stop</dt>
                  <dd>{c.actual_next_stop ? `lap ${c.actual_next_stop}` : "none"}</dd>
                  <dt>Result</dt>
                  <dd className={c.hit ? "hit" : "miss"}>
                    {c.hit ? "HIT" : "MISS"}
                  </dd>
                </dl>
              </div>
            ))}
          </div>
          <p className="note">
            Hit = recommended first stop within ±2 laps of the actual next
            stop, or both no-more-stops.
            {cp.lap >= 55 && arm === "kalman" && (
              <span className="limit-flag"> Known limit at lap 55:
                Verstappen priced 12%, calibrated range roughly 25–30%.
                Late chaser odds are understated; see Limits.</span>
            )}
          </p>
        </div>
      </div>

      <div className="strip mono">
        <span>{arm === "kalman" ? "Filter deg" : "v0.1 deg"}{" "}
          H {cp.filter.deg_s_per_lap.H.toFixed(3)} ·{" "}
          M {cp.filter.deg_s_per_lap.M.toFixed(3)} ·{" "}
          S {cp.filter.deg_s_per_lap.S.toFixed(3)} s/lap</span>
        <span>Cliff ages H {cp.filter.cliff_ages.H} · M {cp.filter.cliff_ages.M} · S {cp.filter.cliff_ages.S}</span>
        <span>Checkpoint compute {cp.compute_seconds.toFixed(1)} s</span>
      </div>
    </div>
  );
}
