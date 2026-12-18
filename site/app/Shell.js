"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Overview", num: "01" },
  { href: "/replay", label: "Replay console", num: "02" },
  { href: "/playground", label: "Playground", num: "03" },
  { href: "/validation", label: "Validation", num: "04" },
  { href: "/post-mortems", label: "Post-mortems", num: "05" },
  { href: "/aerosurrogate", label: "AeroSurrogate", num: "06" },
  { href: "/architecture", label: "Architecture", num: "07" },
];

export default function Shell({ children }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const cleanPath = (path || "/").replace(/\.html$/, "").replace(/\/$/, "") || "/";
  const active = Math.max(0, NAV.findIndex((n) => n.href === cleanPath));
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { if (cleanPath === "/playground") setCollapsed(true); }, [cleanPath]);

  return (
    <div className={`shell${collapsed ? " collapsed" : ""}${open ? " drawer-open" : ""}`}>
      <div className="topbar">
        <button className="burger" aria-label="Open navigation" onClick={() => setOpen(true)}>
          <span /><span /><span />
        </button>
        <Link href="/" className="topbar-brand">Cursira<span className="brand-dot">.</span></Link>
        <span className="topbar-page">{NAV[active].label}</span>
      </div>
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className="side" aria-label="Site navigation">
        <Link href="/" className="side-brand">
          <span className="side-word">
            <strong>Cursira<span className="brand-dot">.</span></strong>
            <small>Personal race strategist</small>
          </span>
        </Link>
        <nav className="side-nav">
          <span className="rail" style={{ transform: `translateY(${active * 52}px)` }} />
          {NAV.map((n, i) => (
            <Link key={n.href} href={n.href}
              className={`side-link${i === active ? " active" : ""}`}
              aria-current={i === active ? "page" : undefined}
              title={n.label}>
              <span className="side-num">{n.num}</span>
              <span className="side-label">{n.label}</span>
            </Link>
          ))}
        </nav>
        <div className="side-foot">
          <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">GitHub</a>
          <a href="https://linkedin.com/in/kartikeysingh-ks07">LinkedIn</a>
          <p>Built by Kartikey Singh.<br />Engine: PitWall AI.</p>
          <button className="collapse-btn" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? "»" : "« Collapse"}
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="page" key={path}>{children}</div>
        <footer className="foot">
          <span>CURSIRA · powered by PitWall AI</span>
          <span>Every number exported from repo replay and validation reports. Estimates labelled EST.</span>
        </footer>
      </main>
    </div>
  );
}
