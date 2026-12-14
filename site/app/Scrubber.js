"use client";
import { useEffect, useMemo, useRef, useState } from "react";

const pct = (p) => `${Math.round(p * 100)}%`;
const SERIES = ["ANT", "PIA", "VER", "NOR", "RUS"];
const STYLE = {
  ANT: { color: "#1E5B3A", dash: "" },
  RUS: { color: "#525049", dash: "5 4" },
  PIA: { color: "#C83E2B", dash: "" },
  NOR: { color: "#A65E08", dash: "5 4" },
  VER: { color: "#A65E08", dash: "" },
};
const PRESETS = [
  { lap: 30, label: "both calls hit" },
  { lap: 35, label: "winner first favourite" },
  { lap: 55, label: "known calibration limit" },
];
const LAPS_PER_SECOND = 1.6; // full replay lap 3..55 in about 33 seconds

export default function Scrubber({ data }) {
  const [arm, setArm] = useState("kalman");
  const [t, setT] = useState(55); // continuous lap position, fractional
  const [playing, setPlaying] = useState(false);
  const raf = useRef(null);
  const last = useRef(null);
  const cps = data.arms[arm].checkpoints;
  const minLap = cps[0].lap;
  const maxLap = cps[cps.length - 1].lap;

  useEffect(() => {
    if (!playing) return;
    const step = (now) => {
      if (last.current == null) last.current = now;
      const dt = (now - last.current) / 1000;
      last.current = now;
      setT((cur) => {
        const next = cur + dt * LAPS_PER_SECOND;
        return next >= maxLap ? minLap : next;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf.current);
      last.current = null;
    };
  }, [playing, minLap, maxLap]);

  // Bracketing checkpoints for interpolation. Values between checkpoints
  // are linear interpolation of the causal checkpoint outputs, labelled
  // as replay motion; calls and tyre state come from the last checkpoint.
  const { a, b, f } = useMemo(() => {
    let i = 0;
    while (i < cps.length - 2 && cps[i + 1].lap <= t) i++;
    const a = cps[i];
    const b = cps[Math.min(i + 1, cps.length - 1)];
    const f = b.lap > a.lap ? Math.min(1, Math.max(0, (t - a.lap) / (b.lap - a.lap))) : 0;
    return { a, b, f };
  }, [cps, t]);
  const cp = a; // discrete state: calls, compounds, filter, events
  const lerp = (u, v) => u + (v - u) * f;

  const oddsAt = (c, drv) =>
    (c.odds.find((o) => o.driver === drv) || {}).p_win || 0;
  const liveOdds = useMemo(() => {
    const drivers = new Set([...a.odds, ...b.odds].map((o) => o.driver));
    return [...drivers]
      .map((drv) => ({ driver: drv, p_win: lerp(oddsAt(a, drv), oddsAt(b, drv)) }))
      .sort((u, v) => v.p_win - u.p_win);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, f]);

  const liveTower = useMemo(() => {
    const byDriver = Object.fromEntries(b.tower.map((r) => [r.driver, r]));
    return a.tower
      .map((r) => {
        const s = byDriver[r.driver] || r;
        return {
          ...r,
          gap_s: r.retired || s.retired ? r.gap_s : lerp(r.gap_s, s.gap_s),
          p_win: lerp(r.p_win, s.p_win),
          tyre_age: r.tyre_age + Math.floor(t - a.lap),
        };
      })
      .sort((u, v) =>
        u.retired === v.retired ? u.gap_s - v.gap_s : u.retired ? 1 : -1)
      .map((r, i) => ({ ...r, pos: i + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b, f, t]);

  const series = useMemo(() => SERIES.map((drv) => {
    const pts = cps
      .filter((c) => c.lap <= t)
      .map((c) => ({ lap: c.lap, p: oddsAt(c, drv) }));
    pts.push({ lap: t, p: lerp(oddsAt(a, drv), oddsAt(b, drv)) });
    return { drv, pts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [cps, t, a, b, f]);

  const W = 560, H = 220, L = 40, R = 46, T = 14, B = 26;
  const x = (lap) => L + ((lap - 3) / 52) * (W - L - R);
  const y = (p) => T + (1 - p) * (H - T - B);
  const focus = new Set(cp.calls.map((c) => c.driver));
  const endLabels = series
    .map((s) => ({ drv: s.drv, p: s.pts[s.pts.length - 1].p }))
    .filter((s) => s.p > 0.02)
    .sort((u, v) => y(u.p) - y(v.p));
  if (endLabels.length) endLabels[0].ly = y(endLabels[0].p) + 4;
  for (let i = 1; i < endLabels.length; i++) {
    endLabels[i].ly = Math.max(y(endLabels[i].p) + 4, endLabels[i - 1].ly + 14);
  }
  const labelY = Object.fromEntries(endLabels.map((s) => [s.drv, s.ly]));
  const planLabel = (plan) =>
    plan && /^0-stop [SMH]$/.test(plan) ? "run to the flag on current tyre" : plan;
  const smoothPath = (pts) => {
    const P = pts.map((pt) => [x(pt.lap), y(pt.p)]);
    if (P.length < 3) return "M" + P.map((q) => q.join(",")).join(" L");
    let d = `M${P[0][0]},${P[0][1]}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1],
        p3 = P[Math.min(P.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  };
  const jump = (lap) => { setPlaying(false); setT(lap); };

  return (
    <div>
      <div className="label">
        Causal replay · Abu Dhabi GP 2026 · model sees laps 1..L only ·
        motion interpolated between checkpoints
      </div>
      <div className="controls">
        <span className="lapread">Lap {Math.floor(t)}<span className="note"> / 58</span></span>
        <button onClick={() => jump(Math.max(minLap, Math.floor(t) - 1))}>Prev</button>
        <button onClick={() => setPlaying(!playing)} aria-pressed={playing}>
          {playing ? "Pause" : "Play live"}
        </button>
        <button onClick={() => jump(Math.min(maxLap, Math.floor(t) + 1))}>Next</button>
        <input type="range" min={minLap} max={maxLap} step="0.01" value={t}
          aria-label="Replay lap"
          onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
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
            aria-pressed={Math.floor(t) === p.lap}
            onClick={() => jump(p.lap)}>
            <span className="mono">L{p.lap}</span> {p.label}
          </button>
        ))}
        <span className="note" style={{ alignSelf: "center" }}>
          {data.arms[arm].label}. Strategy {data.arms[arm].strategy_hits}/
          {data.arms[arm].strategy_calls} in this arm. Favourite now:{" "}
          <strong style={{ color: "#141413" }}>{liveOdds[0]?.driver}</strong>{" "}
          {liveOdds[0] ? pct(liveOdds[0].p_win) : ""}.
        </span>
      </div>

      <div className="console">
        <div>
          <h3 className="label">Timing tower · lap {Math.floor(t)}</h3>
          <div className="scroll">
            <table className="tower">
              <thead><tr>
                <th>Pos</th><th>Driver</th><th>Tyre</th><th>Gap</th>
                <th>Win</th><th>Call</th>
              </tr></thead>
              <tbody>
                {liveTower.map((r) => (
                  <tr key={r.driver}
                    className={`${focus.has(r.driver) ? "focus" : ""} ${r.retired ? "retired" : ""}`}>
                    <td>{r.pos}</td>
                    <td><span className="drv">{r.driver}</span>{" "}
                      <span className="team">{r.team}</span></td>
                    <td><span className={`comp comp-${r.compound}`}>{r.compound}</span>{" "}
                      {r.tyre_age}L</td>
                    <td>{r.retired ? "RET" : r.pos === 1 ? "leader" : `+${r.gap_s.toFixed(1)}`}</td>
                    <td>{pct(r.p_win)}</td>
                    <td>{r.call || "—"}</td>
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
          <h3 className="label">Win probability · live to lap {Math.floor(t)}</h3>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
            aria-label="Win probability evolution chart">
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <g key={p}>
                <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="#DCD9CE" />
                <text x={L - 6} y={y(p) + 4} fontSize="11" textAnchor="end" fill="#848077">
                  {Math.round(p * 100)}%
                </text>
              </g>
            ))}
            <line x1={x(t)} x2={x(t)} y1={T} y2={H - B}
              stroke="#B8B3A4" strokeDasharray="2 3" />
            {t >= 55 && (
              <g>
                <line x1={x(55)} x2={x(55)} y1={T} y2={H - B}
                  stroke="#A65E08" strokeDasharray="3 3" />
                <text x={x(55) - 5} y={T + 10} fontSize="10.5" textAnchor="end" fill="#A65E08">
                  L55 known limit
                </text>
              </g>
            )}
            {series.map((s) => (
              <g key={s.drv}>
                <path fill="none" stroke={STYLE[s.drv].color}
                  strokeDasharray={STYLE[s.drv].dash}
                  strokeLinecap="round" strokeLinejoin="round"
                  strokeWidth={s.drv === "VER" ? 2.6 : 1.7}
                  d={smoothPath(s.pts)} />
                <circle cx={x(t)} cy={y(s.pts[s.pts.length - 1].p)} r="3.4"
                  fill={STYLE[s.drv].color} stroke="#FFFFFF" strokeWidth="1.2" />
                {labelY[s.drv] !== undefined && (
                  <text x={x(t) + 8} y={labelY[s.drv]}
                    fontSize="11.5" fontWeight="700" fill={STYLE[s.drv].color}>
                    {s.drv}
                  </text>
                )}
              </g>
            ))}
            <text x={L} y={H - 6} fontSize="11" fill="#848077">lap 3</text>
            <text x={W - R} y={H - 6} fontSize="11" textAnchor="end" fill="#848077">lap 55</text>
          </svg>
          {liveOdds.slice(0, 5).map((o) => (
            <div className="oddsbar" key={o.driver}>
              <span className="mono" style={{ fontWeight: 700 }}>{o.driver}</span>
              <div className="track">
                <div className="fill" style={{
                  width: `${o.p_win * 100}%`,
                  background: (STYLE[o.driver] || {}).color || "#141413",
                  transition: "none",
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
            {t >= 55 && arm === "kalman" && (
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
