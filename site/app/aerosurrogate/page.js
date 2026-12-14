import { AeroExplorer, Counter, Reveal } from "../Widgets";

export const metadata = { title: "AeroSurrogate — physics-informed drag surrogate" };

const STATS = [
  { to: 0.9168, decimals: 4, label: "Test R²", ctx: "Pooled spline, SVR and gradient-boosting blend." },
  { to: 0.00522, decimals: 5, label: "Test MAE, Cd", ctx: "Held-out designs, honest split." },
  { to: 0.2020, decimals: 4, label: "Optimiser best Cd", ctx: "Inverse design over the surrogate." },
  { to: 0.6, decimals: 1, suffix: " ms", label: "Prediction latency", ctx: "Conformal intervals attached." },
];

export default function AeroPage() {
  return (
    <>
      <p className="kicker">06 · AeroSurrogate</p>
      <h1 className="display page-title">Drag, predicted <em>with its doubt.</em></h1>
      <p className="lede">
        Physics-informed surrogate over 4,051 car designs: pooled spline,
        pruned SVR and gradient-boosting blend with conformal intervals,
        plus an inverse-design optimiser. The other half of an automotive
        AI specialisation: estimation and control on the pit wall,
        surrogate physics in the wind tunnel.
      </p>
      <Reveal>
        <div className="kpis">
          {STATS.map((s) => (
            <div className="kpi" key={s.label}>
              <div className="kpi-num">
                <Counter to={s.to} decimals={s.decimals} suffix={s.suffix || ""} />
              </div>
              <div className="kpi-label">{s.label}</div>
              <div className="kpi-ctx">{s.ctx}</div>
            </div>
          ))}
        </div>
      </Reveal>
      <Reveal>
        <h2 className="page-h2">Explorer</h2>
        <p className="sub">Drag the shape. Watch the estimate and its conformal band move together.</p>
        <AeroExplorer />
      </Reveal>
      <Reveal>
        <div className="note-grid">
          <div className="panel">
            <h3>Honest caveat</h3>
            <p>GroupKFold R² 0.8881 sits below the 0.895 proof bar, so a
              small part of the headline may be split overlap. Stated here
              because it is true.</p>
          </div>
          <div className="panel">
            <h3>Live product</h3>
            <p>Full model with wheel selector, WWC default.</p>
            <p><a href="https://aerosurrogate.vercel.app/">aerosurrogate.vercel.app</a></p>
          </div>
        </div>
      </Reveal>
    </>
  );
}
