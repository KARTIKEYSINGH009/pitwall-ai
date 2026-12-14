"use client";
import { useEffect, useRef, useState } from "react";

const EASE = (t) => 1 - Math.pow(1 - t, 4);

export function Counter({ to, decimals = 0, prefix = "", suffix = "" }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1400);
        setV(to * EASE(t));
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref}>{prefix}{v.toFixed(decimals)}{suffix}</span>;
}

export function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal${seen ? " in" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>{children}</div>
  );
}

export function Accordion({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="accordion">
      {items.map((it, i) => (
        <div className={`acc-item${open === i ? " open" : ""}`} key={it.title}>
          <button className="acc-head" onClick={() => setOpen(open === i ? -1 : i)}
            aria-expanded={open === i}>
            <span className="acc-num">{String(i + 1).padStart(2, "0")}</span>
            <span className="acc-title">{it.title}</span>
            <span className="acc-icon">{open === i ? "−" : "+"}</span>
          </button>
          <div className="acc-body"><div className="acc-inner">
            <p>{it.body}</p>
            {it.meta && <p className="acc-meta">{it.meta}</p>}
          </div></div>
        </div>
      ))}
    </div>
  );
}

/* Mini live replay preview: cycles real Abu Dhabi checkpoints (kalman arm). */
export function MiniReplay({ data }) {
  const cps = data.arms.kalman.checkpoints;
  const [i, setI] = useState(6);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setI((v) => (v + 1) % cps.length), 1600);
    return () => clearInterval(id);
  }, [playing, cps.length]);
  const cp = cps[i];
  const top = [...cp.odds].sort((a, b) => b.p_win - a.p_win).slice(0, 3);
  const ver = cp.calls.find((c) => c.driver === "VER");
  const W = 520, H = 120;
  const verPts = cps.slice(0, i + 1).map((c) => {
    const p = (c.odds.find((o) => o.driver === "VER") || {}).p_win || 0;
    return `${((c.lap - 3) / 52) * W},${H - 8 - p * (H - 20)}`;
  }).join(" ");
  return (
    <div className="livecard mini">
      <div className="lc-top">
        <span>Abu Dhabi 2026 · Lap {cp.lap}/58</span>
        <button className="mini-toggle" onClick={() => setPlaying(!playing)}>
          {playing ? "Pause" : "Play"}
        </button>
      </div>
      {top.map((o, k) => (
        <div className="lc-row" key={o.driver}>
          <span className="drv">{o.driver}</span>
          <div className="lc-track">
            <div className={`lc-fill${k ? " dim" : ""}`}
              style={{ width: `${Math.max(2, o.p_win * 100)}%` }} />
          </div>
          <span className="pct">{Math.round(o.p_win * 100)}%</span>
        </div>
      ))}
      <svg viewBox={`0 0 ${W} ${H}`} className="mini-curve" role="img"
        aria-label="Verstappen win probability curve to current lap">
        <line x1="0" x2={W} y1={H - 8} y2={H - 8} stroke="#DCD9CE" />
        <polyline points={verPts} fill="none" stroke="#C83E2B" strokeWidth="2.5"
          strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className="lc-call">
        <span className="who">Call · Verstappen</span>
        <span className="what">{ver ? ver.call : "—"}</span>
      </div>
      <p className="lc-note">
        Real causal replay output. At lap {cp.lap} the model had seen laps
        1–{cp.lap} only. Full console on the Replay page.
      </p>
      <div className="mini-dots">
        {cps.map((c, k) => (
          <button key={c.lap} aria-label={`Lap ${c.lap}`}
            className={k === i ? "on" : ""} onClick={() => { setPlaying(false); setI(k); }} />
        ))}
      </div>
    </div>
  );
}

/* AeroSurrogate explorer: simplified EST response surface anchored at the
   verified optimiser best Cd 0.2020. Not the production model. */
export function AeroExplorer() {
  const [angle, setAngle] = useState(18);
  const [ride, setRide] = useState(110);
  const [wheel, setWheel] = useState("WWC");
  const wheelPenalty = { WW: 0.004, WWC: 0, WWS: 0.002 }[wheel];
  const cd = 0.2020
    + Math.pow((angle - 18) / 14, 2) * 0.018
    + Math.pow((ride - 110) / 90, 2) * 0.012
    + wheelPenalty;
  const band = 0.0107;
  return (
    <div className="panel explorer">
      <div className="exp-controls">
        <label>Rear deck angle · <b className="num">{angle}°</b>
          <input type="range" min="6" max="30" step="1" value={angle}
            onChange={(e) => setAngle(Number(e.target.value))} />
        </label>
        <label>Ride height · <b className="num">{ride} mm</b>
          <input type="range" min="70" max="170" step="5" value={ride}
            onChange={(e) => setRide(Number(e.target.value))} />
        </label>
        <div className="exp-wheels" role="group" aria-label="Wheel type">
          {["WW", "WWC", "WWS"].map((w) => (
            <button key={w} aria-pressed={wheel === w} onClick={() => setWheel(w)}>{w}</button>
          ))}
        </div>
      </div>
      <div className="exp-read">
        <span className="label">Predicted drag · EST explorer</span>
        <div className="exp-cd num">{cd.toFixed(4)}</div>
        <div className="exp-band">
          <span style={{ left: `${((cd - band - 0.19) / 0.07) * 100}%`,
            width: `${(2 * band / 0.07) * 100}%` }} />
          <i style={{ left: `${((cd - 0.19) / 0.07) * 100}%` }} />
        </div>
        <p className="note">
          Conformal band ±{band} around the estimate. Simplified response
          surface anchored at the verified optimiser best Cd 0.2020, for
          feel only. Production model: test R² 0.9168, MAE 0.00522,
          about 0.6 ms per prediction.
        </p>
      </div>
    </div>
  );
}
