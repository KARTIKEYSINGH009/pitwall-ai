import Link from "next/link";
import replay from "../public/data/abu_dhabi_2026.json";
import { Counter, MiniReplay, Reveal } from "./Widgets";

const KPIS = [
  { to: 17, suffix: "/26", label: "Abu Dhabi strategy score", ctx: "Causal replay. Frozen v0.1: 15/26." },
  { to: 0.3065, decimals: 4, prefix: "+", suffix: " s", label: "Soft pace RMSE gain", ctx: "5 dry races, causal protocol." },
  { to: 22, label: "Cars simulated", ctx: "Full grid, traffic, dirty air, safety cars." },
  { to: 40, label: "Playground circuits", ctx: "Real F1 outlines, current and historic." },
];

const ROUTES = [
  { href: "/replay", num: "02", title: "Replay console", body: "Abu Dhabi 2026 stepped checkpoint by checkpoint, as if live. Toggle frozen v0.1 against the Kalman filter." },
  { href: "/playground", num: "03", title: "Playground", body: "You are the strategist. Plan up to three stops, call BOX and pace live, beat Cursira over a full race." },
  { href: "/validation", num: "04", title: "Validation", body: "The proof ledger: strategy score, pace benchmark, coverage miss, known limits. Nothing hidden." },
  { href: "/post-mortems", num: "05", title: "Post-mortems", body: "Ideas the data killed, with the evidence that killed them. Coast detector, offline regressions, traffic term." },
  { href: "/aerosurrogate", num: "06", title: "AeroSurrogate", body: "Physics-informed drag surrogate, test R² 0.9168, conformal intervals, inverse-design optimiser." },
  { href: "/architecture", num: "07", title: "Architecture", body: "State, estimate, simulate, decide. Fitted physics, one-command reproduction, contact." },
];

export default function Page() {
  return (
    <>
      <section className="hero-premium">
        <span className="hero-line" style={{ left: "25%" }} />
        <span className="hero-line" style={{ left: "50%" }} />
        <span className="hero-line" style={{ left: "75%" }} />
        <div className="hero-copy">
          <p className="kicker reveal in">Your personal F1 race strategist · powered by PitWall AI</p>
          <h1 className="display">
            <span className="mask"><span>Who wins?</span></span>
            <span className="mask"><span>When to pit?</span></span>
            <span className="mask"><span><em>Answered live.</em></span></span>
          </h1>
          <p className="lede">
            Cursira simulates the rest of the race thousands of times, every
            lap, estimates each car&apos;s tyre state online, and gives you
            the call, with its uncertainty attached.
          </p>
          <div className="cta-row">
            <Link className="cta" href="/replay">See it call Abu Dhabi 2026</Link>
            <Link className="cta ghost" href="/playground">Play strategist vs Cursira</Link>
          </div>
          <p className="hero-meta num">
            Validated causally · 2026 season · next live test Bahrain GP, 14 Mar 2027
          </p>
        </div>
        <MiniReplay data={replay} />
      </section>

      <Reveal>
        <div className="kpis">
          {KPIS.map((k) => (
            <div className="kpi" key={k.label}>
              <div className="kpi-num">
                <Counter to={k.to} decimals={k.decimals || 0}
                  prefix={k.prefix || ""} suffix={k.suffix || ""} />
              </div>
              <div className="kpi-label">{k.label}</div>
              <div className="kpi-ctx">{k.ctx}</div>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal>
        <h2 className="page-h2">Explore</h2>
        <p className="sub">Every section is its own page. Start with the replay, end with the proof.</p>
      </Reveal>
      <div className="route-grid">
        {ROUTES.map((r, i) => (
          <Reveal key={r.href} delay={i * 70}>
            <Link href={r.href} className="route-card">
              <span className="route-num num">{r.num}</span>
              <strong>{r.title}</strong>
              <p>{r.body}</p>
              <span className="route-go">Open →</span>
            </Link>
          </Reveal>
        ))}
      </div>
    </>
  );
}
