"use client";
import { useEffect, useMemo, useRef, useState } from "react";

// Space-Time Strategy Loom: full-width 3D circuit stage over a draggable
// stint tape. Interface is exactly the props Kartikey supplied: the
// Playground owns the simulation engine and setup, this component owns
// the race view and its local interaction state (drag, drawer, pit
// board, popover). Everything else is derived from classification,
// circuit and log, so no engine state leaks across the boundary.

export const GRID = [
  ["VER", "Max Verstappen", "Red Bull Racing", 0.0],
  ["PIA", "Oscar Piastri", "McLaren", 0.07],
  ["NOR", "Lando Norris", "McLaren", 0.12],
  ["ANT", "Kimi Antonelli", "Mercedes", 0.19],
  ["RUS", "George Russell", "Mercedes", 0.24],
  ["LEC", "Charles Leclerc", "Ferrari", 0.33],
  ["HAM", "Lewis Hamilton", "Ferrari", 0.42],
  ["HAD", "Isack Hadjar", "Red Bull Racing", 0.58],
  ["GAS", "Pierre Gasly", "Alpine", 0.72],
  ["ALO", "Fernando Alonso", "Aston Martin", 0.78],
  ["SAI", "Carlos Sainz", "Williams", 0.84],
  ["ALB", "Alexander Albon", "Williams", 0.9],
  ["HUL", "Nico Hulkenberg", "Audi", 0.96],
  ["BEA", "Oliver Bearman", "Haas F1 Team", 1.02],
  ["LAW", "Liam Lawson", "Racing Bulls", 1.08],
  ["COL", "Franco Colapinto", "Alpine", 1.14],
  ["STR", "Lance Stroll", "Aston Martin", 1.2],
  ["BOR", "Gabriel Bortoleto", "Audi", 1.26],
  ["CAM", "Rafael Camara", "Haas F1 Team", 1.32],
  ["LIN", "Arvid Lindblad", "Racing Bulls", 1.38],
  ["PER", "Sergio Perez", "Cadillac", 1.5],
  ["BOT", "Valtteri Bottas", "Cadillac", 1.56],
];
export const TYRE = {
  S: { offset: -0.9, deg: 0.095, cliff: 15, cliffLoss: 0.65 },
  M: { offset: -0.45, deg: 0.062, cliff: 23, cliffLoss: 0.5 },
  H: { offset: 0.0, deg: 0.04, cliff: 33, cliffLoss: 0.4 },
};
// Race parameters come from the selected circuit.
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
// Broadcast colours (Neon spec): team stripes and tyre rings.
const TEAM_COLORS = {
  "Red Bull Racing": "#3671C6", McLaren: "#FF8000", Ferrari: "#E80020",
  Mercedes: "#27F4D2", "Aston Martin": "#229971", Alpine: "#0093CC",
  Williams: "#64C4FF", "Racing Bulls": "#6692FF", Audi: "#00E701",
  "Haas F1 Team": "#B6BABD", Cadillac: "#C8A96A",
};
const TYRE_COLORS = { S: "#C83E2B", M: "#A65E08", H: "#141413" };
export const PACE = {
  push: { delta: -0.34, degMult: 1.85, label: "PUSH" },
  balanced: { delta: 0, degMult: 1.0, label: "BALANCED" },
  conserve: { delta: 0.28, degMult: 0.6, label: "CONSERVE" },
};
// Pit lane crawl is 0.22x race speed, so lane time = loss / (1 - 0.22)
// for the full pit loss to actually be lost. Small stop-time variance.
export function pitLaneTime(pitLoss, underSC) {
  return ((pitLoss + (Math.random() - 0.5) * 3) / 0.78) * (underSC ? 0.55 : 1);
}


// Lando-style 3D circuit ribbon: flat strip follows track path, inner and
// outer edge ribbons, tilted plane projection, extruded thickness.
export function buildRibbon(path) {
  const nums = (path.match(/-?\d+\.\d+|-?\d+/g) || []).map(Number);
  const raw = [];
  for (let i = 0; i + 1 < nums.length; i += 2) raw.push([nums[i], nums[i + 1]]);
  if (raw.length < 3) return null;
  const xs = raw.map((q) => q[0]), ys = raw.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // ViewBox matches the map panel aspect so the ribbon fills it instead of
  // letterboxing. Fit the projected centreline bounds exactly into the box
  // below; margins reserve room for ribbon width, extrusion, shadow, flag
  // and car labels so nothing clips, portrait circuits included.
  const W = 980, H = 500;
  const box = { x0: 36, x1: W - 36, y0: 26, y1: H - 30 };
  // Tilted plane: compress Y, slight skew, like a track model on a table.
  const rawW = Math.max(...xs) - Math.min(...xs);
  const rawH = Math.max(...ys) - Math.min(...ys);
  const rotateTall = rawH > rawW * 1.15;
  const unit = raw.map(([x, y]) => {
    let dx = x - cx, dy = y - cy;
    if (rotateTall) { const t = dx; dx = dy; dy = -t; }
    return { x: dx - dy * 0.14, y: dy * 0.85 + dx * 0.04 };
  });
  const ux = unit.map((q) => q.x), uy = unit.map((q) => q.y);
  const uMinX = Math.min(...ux), uMaxX = Math.max(...ux);
  const uMinY = Math.min(...uy), uMaxY = Math.max(...uy);
  const scale = Math.min((box.x1 - box.x0) / Math.max(1, uMaxX - uMinX),
    (box.y1 - box.y0) / Math.max(1, uMaxY - uMinY));
  const offX = (box.x0 + box.x1) / 2 - ((uMinX + uMaxX) / 2) * scale;
  const offY = (box.y0 + box.y1) / 2 - ((uMinY + uMaxY) / 2) * scale;
  const proj = unit.map((q) => ({ x: q.x * scale + offX, y: q.y * scale + offY }));
  const cum = [0];
  for (let i = 1; i <= proj.length; i++) {
    const a = proj[i - 1], b = proj[i % proj.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[cum.length - 1] || 1;
  const half = 17, depth = 16;
  const inner = [], outer = [];
  for (let i = 0; i < proj.length; i++) {
    const a = proj[(i - 1 + proj.length) % proj.length];
    const b = proj[(i + 1) % proj.length];
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
    outer.push({ x: proj[i].x + nx * half, y: proj[i].y + ny * half });
    inner.push({ x: proj[i].x - nx * half, y: proj[i].y - ny * half });
  }
  const poly = (pts) => pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
  const line = (pts, close = true) =>
    "M" + pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" L") + (close ? " Z" : "");
  const top = poly([...outer, ...[...inner].reverse()]);
  const sideOuter = poly([...outer.map((q) => ({ x: q.x, y: q.y + depth })),
    ...[...outer].reverse()]);
  const sideInner = poly([...inner.map((q) => ({ x: q.x, y: q.y + depth })),
    ...[...inner].reverse()]);
  const shadow = poly([...outer.map((q) => ({ x: q.x + 6, y: q.y + depth + 10 })),
    ...[...inner].reverse().map((q) => ({ x: q.x + 6, y: q.y + depth + 10 }))]);
  function pointAt(frac) {
    const d = (((frac % 1) + 1) % 1) * total;
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < d) i++;
    const seg = Math.max(0.0001, cum[i + 1] - cum[i]);
    const t = (d - cum[i]) / seg;
    const a = proj[i % proj.length], b = proj[(i + 1) % proj.length];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
  const segPts = (f0, f1, n = 24) => Array.from({ length: n + 1 },
    (_, i) => pointAt(f0 + (f1 - f0) * (i / n)));
  // DRS exterior rail: offset 5px outside the outer kerb. Tangent and
  // centre both come from arc length (pointAt), so the rail cannot drift
  // off the ribbon where path points are unevenly spaced. The zone ends
  // before the first big direction change, so it stays on the start
  // straight on every circuit instead of looping round the first corner.
  const drsPts = [];
  let drsAngle0 = null;
  for (let i = 0; i <= 36; i++) {
    const f = 0.002 + 0.088 * (i / 36);
    const a = pointAt(f - 0.004), b = pointAt(f + 0.004);
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (drsAngle0 === null) drsAngle0 = angle;
    let turn = Math.abs(angle - drsAngle0);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    if (f > 0.02 && turn > 0.55) break;
    const c = pointAt(f);
    drsPts.push({ x: c.x + nx * (half + 5), y: c.y + ny * (half + 5), nx, ny });
  }
  return { proj, top, sideOuter, sideInner, shadow, pointAt,
    outerLine: line(outer), innerLine: line(inner), centreLine: line(proj),
    drsRail: line(drsPts, false), arcPath: (f0, f1) => line(segPts(f0, f1, 40), false),
    drsMid: (() => { const m = drsPts[Math.floor(drsPts.length / 2)];
      return { x: m.x + m.nx * 17, y: m.y + m.ny * 17 }; })(), depth };
}

export function freshCars(userDriver, aiDriver, userCompound, raceLaps) {
  return GRID.map(([code, name, team, pace], i) => {
    const isUser = code === userDriver;
    const isAI = code === aiDriver;
    const startCompound = isUser
      ? userCompound
      : isAI || i < 8
        ? "M"
        : i % 5 === 3
          ? "H"
          : i % 3 === 2
            ? "S"
            : "M";
    const fieldPlan = startCompound === "S"
      ? [[Math.round(raceLaps * 0.26) + (i % 3), "M"], [Math.round(raceLaps * 0.66) + (i % 3), "H"]]
      : startCompound === "H"
        ? [[Math.round(raceLaps * 0.5) + (i % 4), "M"]]
        : [[Math.round(raceLaps * 0.42) + (i % 4), "H"]];
    return {
      code, name, team,
      pace: pace + ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 0.36, // race form
      grid: i + 1,
      dist: -i * 0.012, // laps, staggered grid
      compound: startCompound,
      tyreAge: 0,
      wear: 0,
      stops: 0,
      usedCompounds: new Set([startCompound]),
      pitTimer: 0,
      pendingCompound: null,
      paceMode: "balanced",
      finished: false,
      finishTime: null,
      lastLap: null,
      lapStartTime: 0,
      lapCounted: 0,
      isUser, isAI,
      plan: fieldPlan.map((x) => x[0]),
      planCompounds: Object.fromEntries(fieldPlan),
    };
  });
}


export default function SpaceTimeStrategyLoom({
  classification, leaderLap, sc, log, userPlan, aiPlan, circuit,
  pointAt, speed, paused, onSetSpeed, onTogglePause, onSetPace,
  onBoxCall, onQueuePlan, onReset,
}) {
  const RACE_LAPS = circuit.laps;
  const BASE_LAP = circuit.baseLap;
  const PIT_LOSS = circuit.pitLoss;
  const me0 = classification.find((c) => c.isUser);
  const rival0 = classification.find((c) => c.isAI);
  const userDriver = me0 ? me0.code : "";
  const aiDriver = rival0 ? rival0.code : "";
  const startCompound = me0 ? ([...me0.usedCompounds][0] || me0.compound) : "M";
  // Phase is derived, not passed: finished when both protagonists are
  // home, lights until the log records lights out, racing after that.
  const phase = me0 && rival0 && me0.finished && rival0.finished ? "finished"
    : log.some((m) => m.startsWith("Lights out")) ? "racing" : "lights";
  const [lights, setLights] = useState(0);
  useEffect(() => {
    if (phase !== "lights") return;
    if (lights < 5) {
      const id = setTimeout(() => setLights(lights + 1), 650);
      return () => clearTimeout(id);
    }
  }, [phase, lights]);
  const [gapMode, setGapMode] = useState("INT");
  const [loomCompound] = useState("H");
  const [showSheet, setShowSheet] = useState(false);
  const [board, setBoard] = useState(null);
  const [drag, setDrag] = useState(null);
  const [hoverCode, setHoverCode] = useState(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [sheetTab, setSheetTab] = useState("timing");
  const [boardHover, setBoardHover] = useState(false);
  const [cueSeen, setCueSeen] = useState(false);
  const [boxCompound, setBoxCompound] = useState("H");
  const [boxArmed, setBoxArmed] = useState(null);
  const [popover, setPopover] = useState(null);
  const [stageSize, setStageSize] = useState({ w: 1200, h: 560 });
  const [nudge, setNudge] = useState(0);
  const stageRef = useRef(null);
  const pinPrevRef = useRef({});
  useEffect(() => {
    if (!stageRef.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setStageSize(
      { w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, []);
  const prevSpeedRef = useRef(null);
  const lastBoardRef = useRef({ lap: -9, time: 0, text: "" });
  const tapeRef = useRef(null);
  const ribbon = useMemo(() => buildRibbon(circuit.path), [circuit]);
  const clock = leaderLap * BASE_LAP;
  const scLaps = log.map((m) => {
    const hit = m.match(/^Lap (\d+): SAFETY CAR/);
    return hit ? Number(hit[1]) : null;
  }).filter((x) => x !== null);
  const fastest = (() => {
    const timed = classification.filter((c) => c.lastLap && c.dist > 1.5);
    if (!timed.length) return null;
    const best = timed.reduce((a, b) => (b.lastLap < a.lastLap ? b : a));
    return { code: best.code, time: best.lastLap, lap: Math.floor(best.dist) };
  })();

  const me = classification.find((c) => c.isUser);
  const rival = classification.find((c) => c.isAI);
  const myPos = me ? classification.indexOf(me) + 1 : null;
  const aiPos = rival ? classification.indexOf(rival) + 1 : null;
  const leaderDist = classification.length ? Math.max(...classification.map((c) => c.dist)) : 0;

  // Lando-style 3D ribbon map geometry from existing circuit path data.
  // Broadcast derived readouts (display only, simulation untouched)
  const myIdx = me ? classification.indexOf(me) : -1;
  const carAhead = myIdx > 0 ? classification[myIdx - 1] : null;
  const carBehind = myIdx >= 0 && myIdx < classification.length - 1 ? classification[myIdx + 1] : null;
  const gapAheadSec = me && carAhead ? (carAhead.dist - me.dist) * BASE_LAP : null;
  const gapBehindSec = me && carBehind ? (me.dist - carBehind.dist) * BASE_LAP : null;
  const airTemp = 27 + Math.sin(leaderLap / 6) * 1.6;
  const trkTemp = 41 + Math.sin(leaderLap / 5 + 1) * 3.2;
  const tyrePct = me ? Math.max(4, Math.round(100 - (me.wear / TYRE[me.compound].cliff) * 72)) : 0;
  const cliffLap = me ? Math.min(RACE_LAPS, leaderLap + Math.max(0, Math.round((TYRE[me.compound].cliff - me.wear) / (PACE[me.paceMode] || PACE.balanced).degMult))) : 0;
  const fuelKg = Math.max(0, 110 - leaderLap * (110 / Math.max(1, RACE_LAPS)) * 0.96);
  const ersPct = Math.round(62 + Math.sin(clock / 17) * 26);
  const radio = log.slice(0, 4).map((m) => {
    const match = m.match(/^Lap (\d+):\s*(.*)$/);
    const sev = /SAFETY CAR/.test(m) ? "crit" : /Cursira/.test(m) ? "ai" : /YOU|your/.test(m) ? "you" : "info";
    return { lap: match ? match[1] : 1, text: match ? match[2] : m, sev };
  });
  const battle = (() => {
    for (const focus of [me, rival]) {
      if (!focus) continue;
      const i = classification.indexOf(focus);
      for (const j of [i - 1, i + 1]) {
        const other = classification[j];
        if (!other) continue;
        const g = Math.abs(focus.dist - other.dist) * BASE_LAP;
        if (g < 1.5) return { a: classification[Math.min(i, j)], b: classification[Math.max(i, j)], gap: g };
      }
    }
    return null;
  })();
  const undercut = me && rival
    ? (me.dist - PIT_LOSS / BASE_LAP - rival.dist) * BASE_LAP : 0;
  const nextUserStop = [...userPlan].sort((a, b) => a.lap - b.lap).find((x) => x.lap > leaderLap);
  const nextAiStop = aiPlan.find((x) => x.lap > leaderLap);
  const legal = me ? me.usedCompounds.size >= 2 : false;
  const windKmh = Math.round(11 + Math.sin(leaderLap / 4 + 2) * 5);
  const humidity = Math.round(46 + Math.sin(leaderLap / 7) * 12);
  const lapsRemaining = Math.max(0, RACE_LAPS - leaderLap);

  // Sector pips are an estimate derived from each car's current pace,
  // tyre state and a stable per-sector variation. Purple = best in field
  // for that sector, green = quicker than field median, yellow = slower.
  const sectorColors = (() => {
    const scores = classification.map((car) => [0, 1, 2].map((sec) => {
      const seed = (car.code.charCodeAt(0) * 7 + car.code.charCodeAt(1) * 13 + sec * 29 + leaderLap * 3) % 17;
      return car.pace + TYRE[car.compound].offset
        + TYRE[car.compound].deg * car.wear + (seed / 17 - 0.5) * 0.24;
    }));
    const medians = [0, 1, 2].map((sec) => {
      const sorted = scores.map((x) => x[sec]).sort((a, b) => a - b);
      return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    });
    const bests = [0, 1, 2].map((sec) =>
      scores.length ? Math.min(...scores.map((x) => x[sec])) : 0);
    const out = {};
    classification.forEach((car, i) => {
      out[car.code] = scores[i].map((v, sec) =>
        v <= bests[sec] + 0.001 ? "#141413" : v < medians[sec] ? "#1E5B3A" : "#A65E08");
    });
    return out;
  })();

  // Projected finish EST: integrate each car stint by stint to race
  // distance. Wear grows lap by lap inside a stint and resets at each
  // planned stop, so a fresh set earns its pace back over the laps it
  // actually runs, and a long stint pays its full degradation and cliff
  // cost. Every car is charged full PIT_LOSS for each of its own
  // remaining planned stops, user, AI and field alike. No separate
  // fresh-tyre bonus: the wear integration already covers it.
  // Balanced pace for all cars, fuel burn included, traffic and safety
  // cars excluded. A stop on lap L starts at distance L - 1, matching
  // the stint segments on the tape.
  const planFor = (car) => {
    if (car.isUser) return userPlan.filter((x) => x.lap > leaderLap);
    if (car.isAI) return aiPlan.filter((x) => x.lap > leaderLap);
    return (car.plan || []).filter((x) => x > leaderLap)
      .map((lap) => ({ lap,
        compound: (car.planCompounds && car.planCompounds[lap]) || "H" }));
  };
  const projectedTime = (car, stopsOverride) => {
    const stops = [...(stopsOverride || planFor(car))]
      .filter((x) => x.lap - 1 > car.dist && x.lap < RACE_LAPS)
      .sort((a, b) => a.lap - b.lap);
    let time = 0;
    let cur = car.dist;
    // A car already in the lane has paid part of its loss; charge the
    // remainder and project it on the incoming compound, wear reset.
    let compound = car.pitTimer > 0 && car.pendingCompound
      ? car.pendingCompound : car.compound;
    let wear = car.pitTimer > 0 && car.pendingCompound ? 0 : car.wear;
    if (car.pitTimer > 0) time += car.pitTimer * 0.78;
    const bounds = [...stops.map((x) => ({ at: x.lap - 1, next: x.compound })),
      { at: RACE_LAPS, next: null }];
    for (const bound of bounds) {
      const n = bound.at - cur;
      if (n > 0) {
        const tyre = TYRE[compound];
        const avgWear = wear + n / 2;
        // Cliff loss integrated over the wear trajectory, not sampled.
        const a = wear - tyre.cliff, b = wear + n - tyre.cliff;
        const cliffIntegral = b <= 0 ? 0 : a >= 0 ? ((a + b) / 2) * n : (b * b) / 2;
        const lapTime = BASE_LAP + car.pace + tyre.offset
          + tyre.deg * circuit.degFactor * avgWear
          + (tyre.cliffLoss * 0.15 * cliffIntegral) / n
          - 0.055 * (cur + n / 2); // fuel burn, same curve as the sim
        time += n * lapTime;
      }
      if (bound.next) {
        time += PIT_LOSS;
        cur = bound.at;
        compound = bound.next;
        wear = 0;
      }
    }
    return time;
  };
  const projTimes = classification.map((car) => ({
    code: car.code, time: projectedTime(car),
  }));
  const projPosOf = (focus, focusTime) => {
    if (!focus) return null;
    let pos = 1;
    for (const other of projTimes) {
      if (other.code === focus.code) continue;
      if (other.time < focusTime) pos += 1;
    }
    return pos;
  };
  // Expected points EST: pairwise finish probabilities from the same
  // projected times, combined into a position distribution. Uncertainty
  // is wide early (safety cars, traffic, stop variance) and narrows as
  // laps run out. WIN% below uses the identical pairwise term, so the
  // duel card cannot show a coin-flip win beside a points cliff.
  const projSigma = 3 + lapsRemaining * 0.14;
  const expectedPts = (focus, focusTime) => {
    if (!focus) return { pts: 0, pos: null };
    let dist = [1];
    for (const other of projTimes) {
      if (other.code === focus.code) continue;
      const q = 1 / (1 + Math.exp(-(focusTime - other.time) / projSigma));
      const next = new Array(dist.length + 1).fill(0);
      dist.forEach((p, k) => { next[k] += p * (1 - q); next[k + 1] += p * q; });
      dist = next;
    }
    const pts = dist.reduce((sum, p, k) => sum + p * (POINTS[k] || 0), 0);
    return { pts, pos: projPosOf(focus, focusTime) };
  };
  const aiProjPos = rival ? projPosOf(rival, projectedTime(rival)) : null;

  // Top-3 alternative plans ranked by expected points (estimate).
  const altPlans = (() => {
    if (!me || phase !== "racing" || lapsRemaining < 4) return [];
    const legalCompound = (c) => me.usedCompounds.size >= 2 || !me.usedCompounds.has(c)
      ? c : (c === "S" ? "M" : "S");
    const late = Math.min(RACE_LAPS - 3, leaderLap + Math.max(8, Math.round(lapsRemaining * 0.55)));
    const candidates = [
      { name: `BOX NOW → ${legalCompound(lapsRemaining < 18 ? "S" : "H")}`,
        plan: [{ lap: leaderLap + 1, compound: legalCompound(lapsRemaining < 18 ? "S" : "H") }] },
      { name: `STAY → BOX L${Math.min(RACE_LAPS - 2, leaderLap + 6)} ${legalCompound("H")}`,
        plan: [{ lap: Math.min(RACE_LAPS - 2, leaderLap + 6), compound: legalCompound("H") }] },
      { name: `ATTACK L${Math.min(RACE_LAPS - 4, leaderLap + 3)} S → L${late} ${legalCompound("M")}`,
        plan: [
          { lap: Math.min(RACE_LAPS - 4, leaderLap + 3), compound: legalCompound("S") },
          { lap: late, compound: legalCompound("M") },
        ] },
    ];
    return candidates.map((cand) => {
      const candTime = projectedTime(me, cand.plan);
      const { pts: expPts, pos: projPos } = expectedPts(me, candTime);
      return { ...cand, projPos, expPts };
    }).sort((a, b) => b.expPts - a.expPts);
  })();
  function queuePlan(plan) { onQueuePlan(plan); }

  // Map labels for focus cars + leader, pushed apart when cars run close.
  const labelPos = (() => {
    const vb = [0, 0, 980, 500];
    const [vx, vy, vw, vh] = vb.length === 4 ? vb : [0, 0, 520, 310];
    const seen = new Set();
    const items = [];
    for (const car of [me, rival, classification[0]]) {
      if (!car || seen.has(car.code)) continue;
      seen.add(car.code);
      const pt = pointAt(car.dist);
      let ox = pt.x - (vx + vw / 2), oy = pt.y - (vy + vh / 2);
      const om = Math.hypot(ox, oy) || 1;
      items.push({ code: car.code,
        x: pt.x + (ox / om) * 28, y: pt.y + (oy / om) * 28 });
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (Math.abs(a.x - b.x) < 52 && Math.abs(a.y - b.y) < 24) {
            b.y += b.y >= a.y ? 24 : -24;
            if (Math.abs(a.x - b.x) < 26) b.x += b.x >= a.x ? 28 : -28;
          }
        }
      }
    }
    const out = {};
    for (const it of items) {
      out[it.code] = {
        x: Math.min(vx + vw - 27, Math.max(vx + 27, it.x)),
        y: Math.min(vy + vh - 13, Math.max(vy + 13, it.y)),
      };
    }
    return out;
  })();

  // ---- Space-Time Loom derived state (spatial blueprint) ----
  const pastStops = userPlan.filter((x) => x.lap <= leaderLap);
  const futureStops = [...(drag ? drag.plan : userPlan)]
    .filter((x) => x.lap > leaderLap).sort((a, b) => a.lap - b.lap);
  const activeStop = futureStops[0] || null;
  const pinLap = activeStop ? activeStop.lap
    : Math.max(leaderLap + 1, Math.min(RACE_LAPS - 1, leaderLap + 8));
  const pinCompound = activeStop ? activeStop.compound : loomCompound;
  const currentEpts = me
    ? expectedPts(me, projectedTime(me, userPlan.filter((x) => x.lap > leaderLap)))
    : { pts: 0, pos: null };
  const altBeatsCurrent = Boolean(altPlans[0]
    && altPlans[0].expPts > currentEpts.pts + 0.05);
  const optimalLap = Math.max(leaderLap + 1, Math.min(RACE_LAPS - 2,
    (altBeatsCurrent && altPlans[0].plan[0] ? altPlans[0].plan[0].lap
      : activeStop ? activeStop.lap : cliffLap - 2)));
  const windowLo = Math.max(leaderLap + 1, optimalLap - 3);
  const windowHi = Math.min(RACE_LAPS - 2, optimalLap + 2);
  const planCompounds = new Set([
    ...(me ? [...me.usedCompounds] : [startCompound]),
    ...futureStops.map((x) => x.compound)]);
  const planLegal = planCompounds.size >= 2;
  const loom = (() => {
    if (!me || phase === "setup") return null;
    const delta = Math.max(0, pinLap - 1 - me.dist);
    const loss = (PIT_LOSS * (sc > 0 ? 0.55 : 1)) / BASE_LAP;
    const advance = (c) => {
      const lt = BASE_LAP + c.pace + TYRE[c.compound].offset
        + TYRE[c.compound].deg * circuit.degFactor * (c.wear + delta / 2);
      return c.dist + delta * (BASE_LAP / Math.max(1, lt));
    };
    const rejoinDist = advance(me) - loss;
    const others = classification.filter((c) => !c.isUser)
      .map((c) => ({ car: c, proj: advance(c) }));
    const projMap = Object.fromEntries(others.map((o) => [o.car.code, o.proj]));
    const ahead = others.filter((o) => o.proj > rejoinDist)
      .sort((a, b) => a.proj - b.proj);
    const behind = others.filter((o) => o.proj <= rejoinDist)
      .sort((a, b) => b.proj - a.proj);
    const gapA = ahead.length ? (ahead[0].proj - rejoinDist) * BASE_LAP : null;
    const gapB = behind.length ? (rejoinDist - behind[0].proj) * BASE_LAP : null;
    const clear = !(gapA !== null && gapA < 1.2) && !(gapB !== null && gapB < 1.0);
    const verdict = gapA !== null && gapA < 1.2
      ? `TRAFFIC · rejoins in dirty air behind ${ahead[0].car.code}`
      : gapB !== null && gapB < 1.0
        ? `UNDER PRESSURE · ${behind[0].car.code} on your gearbox`
        : "CLEAR AIR · clean rejoin, fresh tyres can push";
    const rivalProj = rival ? advance(rival) : null;
    return { rejoinDist, pos: ahead.length + 1, gapA, gapB, clear, projMap,
      aheadCode: ahead.length ? ahead[0].car.code : null,
      behindCode: behind.length ? behind[0].car.code : null, verdict,
      rivalProjDist: rivalProj,
      undercutDelta: rivalProj !== null ? (rejoinDist - rivalProj) * BASE_LAP + PIT_LOSS * (sc > 0 ? 0.55 : 1) : null,
      vsRival: rivalProj !== null ? (rejoinDist - rivalProj) * BASE_LAP : null };
  })();
  // Expected points EST for a stop list, same projection as the duel
  // card and the alternative plans. Labelled EST wherever shown.
  const eptsFor = (stops) => (me
    ? expectedPts(me, projectedTime(me, stops)) : { pts: 0, pos: null });
  const myEpts = eptsFor(futureStops);
  const aiEpts = rival
    ? expectedPts(rival, projectedTime(rival)) : { pts: 0, pos: null };
  // Win probability vs rival from the projected finish gap, drag-aware,
  // with the same uncertainty scale as E[PTS].
  const winProb = me && rival
    ? Math.round(100 / (1 + Math.exp(
        -(projectedTime(rival) - projectedTime(me, futureStops)) / projSigma)))
    : 50;
  const baseEpts = eptsFor(userPlan.filter((x) => x.lap > leaderLap));
  const eptsDelta = drag ? myEpts.pts - baseEpts.pts : 0;
  const proxCars = (() => {
    if (myIdx < 0) return [];
    const start = Math.max(0, Math.min(myIdx - 2, classification.length - 5));
    return classification.slice(start, start + 5)
      .map((car) => ({ car, pos: classification.indexOf(car) + 1 }));
  })();
  const cursiraOutside = rival && !proxCars.some(({ car }) => car.isAI);
  const tapePct = (lap) => Math.max(0, Math.min(100,
    ((lap - 1) / Math.max(1, RACE_LAPS - 1)) * 100));
  const tapeX = (lap) => `${tapePct(lap)}%`;
  // Stint segments across Lap 1..N for tape track 1 and the Cursira rail.
  const segmentsFor = (stops, firstCompound) => {
    const bounds = [1, ...stops.map((s) => s.lap), RACE_LAPS + 1];
    const comps = [firstCompound, ...stops.map((s) => s.compound)];
    return comps.map((compound, i) => ({
      compound, from: bounds[i], to: bounds[i + 1] - 1,
      laps: bounds[i + 1] - bounds[i],
    })).filter((s) => s.laps > 0);
  };
  const userSegments = segmentsFor(
    [...pastStops, ...futureStops].sort((a, b) => a.lap - b.lap), startCompound);
  const aiSegments = segmentsFor(aiPlan, "M");
  // Seismograph cliff histogram: one bar per lap, pace loss EST.
  // Wear resets at each planned stop, bars past cliff erupt vermilion.
  const seismo = (() => {
    if (!me) return [];
    const bars = [];
    const stopsSorted = [...pastStops, ...futureStops].sort((a, b) => a.lap - b.lap);
    let segStart = 1, compound = startCompound;
    const bounds = [...stopsSorted.map((x) => ({ lap: x.lap, next: x.compound })),
      { lap: RACE_LAPS + 1, next: null }];
    for (const bound of bounds) {
      for (let lap = segStart; lap < bound.lap && lap <= RACE_LAPS; lap++) {
        const tyre = TYRE[compound];
        let wear;
        if (lap <= leaderLap) wear = Math.max(0, me.wear - (leaderLap - lap));
        else if (segStart <= leaderLap) wear = me.wear + (lap - leaderLap);
        else wear = lap - segStart;
        const loss = tyre.deg * circuit.degFactor * wear
          + (wear > tyre.cliff ? tyre.cliffLoss * (wear - tyre.cliff) * 0.15 : 0);
        bars.push({ lap, loss, pastCliff: wear > tyre.cliff, past: lap <= leaderLap });
      }
      segStart = bound.lap;
      if (bound.next) compound = bound.next;
    }
    return bars;
  })();
  const detents = [
    { lap: leaderLap + 1, tag: "BOX NOW" },
    ...(nextAiStop ? [{ lap: nextAiStop.lap - 1, tag: "UNDERCUT -1L" }] : []),
    { lap: optimalLap, tag: "OPTIMAL" },
  ].filter((d) => d.lap > leaderLap && d.lap < RACE_LAPS - 1);
  function commitFuture(stops) {
    queuePlan([...pastStops, ...stops].sort((a, b) => a.lap - b.lap));
  }
  function handleDown(e, idx) {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (speed >= 10 && prevSpeedRef.current === null) {
      prevSpeedRef.current = speed; onSetSpeed(2); // drop 5x/10x to 1x on drag
    }
    setDrag({ idx, plan: futureStops.map((x) => ({ ...x })),
      startX: e.clientX, moved: 0, detent: null });
    if (!cueSeen) {
      setCueSeen(true);
      try { localStorage.setItem("cursira-loom-cue", "1"); } catch { /* private mode */ }
    }
  }
  function handleMove(e) {
    if (!drag || !tapeRef.current) return;
    const rect = tapeRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    let lap = Math.round(1 + ratio * (RACE_LAPS - 1));
    let detent = null;
    for (const d of detents) {
      if (Math.abs(lap - d.lap) <= 1) { lap = d.lap; detent = d.tag; break; }
    }
    lap = Math.max(leaderLap + 1, Math.min(RACE_LAPS - 2, lap));
    const plan = drag.plan.map((x) => ({ ...x }));
    plan[drag.idx].lap = lap;
    for (let j = drag.idx + 1; j < plan.length; j++) {
      plan[j].lap = Math.min(RACE_LAPS - 2, Math.max(plan[j].lap, plan[j - 1].lap + 3));
    }
    for (let j = drag.idx - 1; j >= 0; j--) {
      plan[j].lap = Math.max(leaderLap + 1, Math.min(plan[j].lap, plan[j + 1].lap - 3));
    }
    setDrag({ ...drag, plan, detent,
      moved: Math.max(drag.moved, Math.abs(e.clientX - drag.startX)) });
  }
  function handleUp() {
    if (!drag) return;
    if (drag.moved < 5) setPopover(popover === drag.idx ? null : drag.idx);
    else { commitFuture(drag.plan); setPopover(null); }
    if (prevSpeedRef.current !== null) {
      onSetSpeed(prevSpeedRef.current); prevSpeedRef.current = null;
    }
    setDrag(null);
  }
  function addStop() {
    if (futureStops.length >= 3) return;
    const last = futureStops[futureStops.length - 1];
    const lap = Math.min(RACE_LAPS - 2,
      Math.max(leaderLap + 4, (last ? last.lap + 12 : leaderLap + 10)));
    const compound = planLegal ? "S"
      : ["S", "M", "H"].find((c) => !planCompounds.has(c)) || "S";
    commitFuture([...futureStops, { lap, compound }]);
  }
  function optimizePlan() {
    // Only queue an alternative the same model rates above the current
    // plan. Otherwise OPTIMIZE would quietly make the plan worse.
    if (altBeatsCurrent) commitFuture(altPlans[0].plan);
  }
  function armBox() {
    if (boxArmed) {
      onBoxCall([...pastStops, ...futureStops.filter((x) => x.lap !== boxArmed)].sort((a, b) => a.lap - b.lap));
      setBoxArmed(null);
      return;
    }
    const lap = Math.min(RACE_LAPS - 2, leaderLap + 1);
    const rest = futureStops.slice(1).filter((x) => x.lap >= lap + 3);
    onBoxCall([...pastStops, { lap, compound: boxCompound }, ...rest].sort((a, b) => a.lap - b.lap));
    setBoxArmed(lap);
  }
  useEffect(() => {
    if (boxArmed && leaderLap >= boxArmed) setBoxArmed(null);
  }, [leaderLap, boxArmed]);
  useEffect(() => {
    try { if (localStorage.getItem("cursira-loom-cue")) setCueSeen(true); } catch { /* ignore */ }
  }, []);
  // First-load handle micro-nudge replaces the banner cue.
  useEffect(() => {
    if (phase !== "racing" || cueSeen || !futureStops.length) return;
    const a = setTimeout(() => setNudge(18), 700);
    const b = setTimeout(() => setNudge(0), 1600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [phase, cueSeen, futureStops.length]);
  // Locked drafting frame while racing: body class drives shell CSS.
  useEffect(() => {
    document.body.classList.add("loom-racing");
    window.scrollTo({ top: 0 });
    return () => document.body.classList.remove("loom-racing");
  }, []);
  // Pit board: severity tiers, dwell, dedup and P3 cooldown.
  useEffect(() => {
    if (phase !== "racing" || !log.length) return;
    const msg = log[0];
    const tier = /SAFETY CAR|Cursira strategist calls|Cursira strategist takes|cliff|MUST STOP|disqualif/i.test(msg) ? 1
      : /pit window|undercut|dirty air|BOX|planned stop|rejoins/i.test(msg) ? 2 : 3;
    const now = Date.now();
    const last = lastBoardRef.current;
    if (last.text === msg) return;
    if (tier === 3 && (leaderLap - last.lap < 3 || now - last.time < 8000)) return;
    lastBoardRef.current = { lap: leaderLap, time: now, text: msg };
    setBoard({ text: msg, tier });
  }, [log, phase, leaderLap]);
  useEffect(() => {
    if (!board || boardHover) return;
    const id = setTimeout(() => setBoard(null), board.tier === 1 ? 7500 : 5500);
    return () => clearTimeout(id);
  }, [board, boardHover]);
  // Keyboard choreography for the pit wall.
  useEffect(() => {
    if (phase === "setup") return;
    const speeds = [2, 4, 10, 20];
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      if (e.key === "Tab") { e.preventDefault(); setShowSheet((s) => !s); return; }
      if (e.key === "Escape") {
        if (board) setBoard(null);
        else if (showSheet) setShowSheet(false);
        else setPopover(null);
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space" && tag !== "BUTTON") {
        e.preventDefault(); if (phase === "racing") onTogglePause();
      } else if (e.key === "1") onSetPace("conserve");
      else if (e.key === "2") onSetPace("balanced");
      else if (e.key === "3") onSetPace("push");
      else if (e.key === "b" || e.key === "B") { if (phase === "racing") armBox(); }
      else if (e.key === "[" || e.key === "]") {
        const i = speeds.indexOf(speed);
        const next = e.key === "]" ? Math.min(3, i + 1) : Math.max(0, i - 1);
        onSetSpeed(speeds[next < 0 ? 0 : next]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Flag pins v2: HTML overlay in screen px, projected outward along
  // blended normal (local normal + centroid vector), 2D repulsion,
  // damping. Mobile max 3 pins, compact copy, crisp 10px text.
  const pins = (() => {
    if (!me || !rival || phase === "setup") return [];
    const leader = classification[0];
    const items = [
      { kind: "you", car: me, label: narrow ? `${me.code} P${myPos}` : `P${myPos} · ${me.code} · ${me.compound}${me.tyreAge}` },
      { kind: "ai", car: rival, label: rival.pitTimer > 0
        ? (narrow ? `${rival.code} BOX` : `P${aiPos} · ${rival.code} · BOXING`)
        : (narrow ? `${rival.code} AI` : `P${aiPos} · ${rival.code} · AI`) },
    ];
    if (!narrow && leader && !leader.isUser && !leader.isAI) {
      items.push({ kind: "p1", car: leader, label: `P1 · ${leader.code}` });
    }
    if (loom && phase === "racing" && me.pitTimer <= 0) {
      items.push({ kind: "ghost", car: null, dist: loom.rejoinDist,
        label: narrow ? `RJ P${loom.pos}` : loom.clear ? `REJOIN P${loom.pos} · CLEAR`
          : `REJOIN P${loom.pos} · +${loom.gapA !== null ? loom.gapA.toFixed(1) : "0.0"}s ${loom.aheadCode || ""}` });
    }
    const W = Math.max(300, stageSize.w), H = Math.max(200, stageSize.h);
    const scale = Math.min(W / 980, H / 500);
    const offX = (W - 980 * scale) / 2, offY = (H - 500 * scale) / 2;
    const placed = items.map((it) => {
      const dist = it.car ? it.car.dist : it.dist;
      const pt = pointAt(dist);
      const a = pointAt(dist - 0.003), b = pointAt(dist + 0.003);
      let nx = -(b.y - a.y), ny = b.x - a.x;
      const nm = Math.hypot(nx, ny) || 1; nx /= nm; ny /= nm;
      let cxv = pt.x - 490, cyv = pt.y - 250;
      const cm = Math.hypot(cxv, cyv) || 1; cxv /= cm; cyv /= cm;
      if (nx * cxv + ny * cyv > 0) { nx = -nx; ny = -ny; } // outward, away from centroid
      let ox = nx * 0.5 + cxv * 0.5, oy = ny * 0.5 + cyv * 0.5;
      const om = Math.hypot(ox, oy) || 1; ox /= om; oy /= om;
      const px = pt.x * scale + offX, py = pt.y * scale + offY;
      const w = it.label.length * (narrow ? 6.2 : 7.2) + 16;
      const h = narrow ? 20 : 23;
      return { ...it, x: pt.x, y: pt.y, px, py, w, h, scale, offX, offY,
        plateX: px + ox * 62, plateY: py + oy * 62 - 6 };
    });
    for (let iter = 0; iter < 8; iter++) {
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const A = placed[i], B = placed[j];
          const dx = B.plateX - A.plateX, dy = B.plateY - A.plateY;
          const needX = (A.w + B.w) / 2 + 6, needY = (A.h + B.h) / 2 + 5;
          if (Math.abs(dx) < needX && Math.abs(dy) < needY) {
            const pushX = (needX - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1);
            const pushY = (needY - Math.abs(dy)) / 2 * (dy >= 0 ? 1 : -1);
            if (Math.abs(pushX) < Math.abs(pushY)) { A.plateX -= pushX; B.plateX += pushX; }
            else { A.plateY -= pushY; B.plateY += pushY; }
          }
        }
      }
      for (const p of placed) {
        p.plateX = Math.min(W - p.w / 2 - 4, Math.max(p.w / 2 + 4, p.plateX));
        p.plateY = Math.min(H - p.h / 2 - 4, Math.max(p.h / 2 + 4, p.plateY));
      }
    }
    for (const p of placed) {
      const prev = pinPrevRef.current[p.kind];
      if (prev && Math.hypot(p.plateX - prev.x, p.plateY - prev.y) > 4) {
        p.plateX = prev.x + (p.plateX - prev.x) * 0.6;
        p.plateY = prev.y + (p.plateY - prev.y) * 0.6;
      }
      pinPrevRef.current[p.kind] = { x: p.plateX, y: p.plateY };
      p.svgPlateX = (p.plateX - offX) / scale;
      p.svgPlateY = (p.plateY - offY) / scale;
    }
    return placed;
  })();
  const pinCodes = new Set(pins.filter((p) => p.car).map((p) => p.car.code));
  const hoverCar = hoverCode
    ? classification.find((c) => c.code === hoverCode) : null;
  const battleWithMe = battle && me
    && (battle.a.code === me.code || battle.b.code === me.code) ? battle : null;
  const pitCar = me && me.pitTimer > 0 ? me
    : rival && rival.pitTimer > 0 ? rival : null;
  const compoundRing = (c, age) => (
    <span className="loom-ringwrap" title={`${c === "S" ? "Soft" : c === "M" ? "Medium" : "Hard"}${age !== undefined ? `, ${age} laps` : ""}`}>
      <span className="loom-ring" style={{ borderColor: TYRE_COLORS[c], color: TYRE_COLORS[c] }}>{c}</span>
      {age !== undefined ? <small className="loom-age">{age}</small> : null}
    </span>
  );
  return (
        <div className="loom-shell">
          <header className="loom-rail">
            <div className="loom-rail-left">
              <span className="loom-title">{circuit.name}</span>
              <span className="loom-lap">{Math.min(leaderLap, RACE_LAPS)}<span> / {RACE_LAPS}</span></span>
              <span className={sc > 0 ? "bc-flag sc" : "bc-flag green"}>
                {phase === "lights" ? "FORMATION" : paused ? "PAUSED" : sc > 0 ? "SAFETY CAR" : "GREEN"}
              </span>
              {phase === "lights" && (
                <span className="pg-lights" aria-label="Start lights">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} className={i < lights ? "light on" : "light"} />
                  ))}
                </span>
              )}
            </div>
            <div className="loom-rail-well">
              {board && phase === "racing" ? (
                <div className={`loom-board tier-${board.tier}`} role="status"
                  onMouseEnter={() => setBoardHover(true)}
                  onMouseLeave={() => setBoardHover(false)}>
                  <span className="loom-board-text">
                    <strong>{board.text.replace(/^Lap (\d+):\s*/, "L$1 · ")}</strong>
                    <small>{board.tier === 1 ? "CRITICAL" : board.tier === 2 ? "TACTICAL" : "TELEMETRY"} · PIT BOARD</small>
                  </span>
                  {board.tier === 1 && /Cursira/.test(board.text) && (
                    <button className="loom-cover" onClick={() => { armBox(); setBoard(null); }}>
                      COVER L{leaderLap + 1}
                    </button>
                  )}
                  <button aria-label="Dismiss pit board" onClick={() => setBoard(null)}>×</button>
                </div>
              ) : (
                <span className="loom-ambient" title="Estimated conditions, not live telemetry">
                  TRK {trkTemp.toFixed(0)}°C · AIR {airTemp.toFixed(0)}°C · DRY EST
                  {phase === "racing" ? ` · NEXT WINDOW L${windowLo}–L${windowHi} EST` : ""}
                </span>
              )}
            </div>
            <div className="loom-controls">
              <span className="loom-mechbar" role="group" aria-label="Simulation speed">
                {phase === "racing" && (
                  <button aria-pressed={paused} onClick={onTogglePause}>
                    {paused ? "RESUME" : "PAUSE"}
                  </button>
                )}
                {[[2, "1x"], [4, "2x"], [10, "5x"], [20, "10x"]].map(([v, label]) => (
                  <button key={v} aria-pressed={speed === v} onClick={() => onSetSpeed(v)}>{label}</button>
                ))}
              </span>
              <button onClick={() => { setSheetTab("log"); setShowSheet(true); }}
                title="Engineer log">LOG {String(log.length).padStart(2, "0")}</button>
              <button onClick={() => { setSheetTab("timing"); setShowSheet(true); }}>FIELD [TAB]</button>
              <button onClick={() => onReset()}>SETUP</button>
            </div>
          </header>
          <section className="loom-stage" aria-label="Live circuit" ref={stageRef}>
            <span className="loom-reg tl" aria-hidden="true" />
            <span className="loom-reg tr" aria-hidden="true" />
            <span className="loom-reg bl" aria-hidden="true" />
            <span className="loom-reg br" aria-hidden="true" />
            {drag && loom && (
              <span className="loom-timelens">
                TIME-LENS · PROJECTING L{pinLap} PIT EXIT EST
              </span>
            )}
            <svg viewBox="0 0 980 500" preserveAspectRatio="xMidYMid meet" role="img"
              aria-label="Live 3D circuit map" className="ribbon-map loom-map">
              <defs>
                <pattern id="checker" width="8" height="8" patternUnits="userSpaceOnUse">
                  <rect width="8" height="8" fill="#FFFFFF" />
                  <rect width="4" height="4" fill="#141413" />
                  <rect x="4" y="4" width="4" height="4" fill="#141413" />
                </pattern>
              </defs>
              {ribbon && (<>
                <polygon points={ribbon.sideInner} fill="#3A382F" />
                <polygon points={ribbon.sideOuter} fill="#2B2A27" />
                <polygon points={ribbon.top} fill="#1C1B19" strokeLinejoin="round" />
                <path d={ribbon.outerLine} fill="none" stroke="#141413" strokeWidth="5.4" strokeLinejoin="round" />
                <path d={ribbon.outerLine} fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinejoin="round" />
                <path d={ribbon.innerLine} fill="none" stroke="#C83E2B" strokeWidth="3.2" strokeLinejoin="round" />
                <path d={ribbon.drsRail} fill="none" stroke="#1E5B3A" strokeWidth="2" strokeLinecap="round" />
                <path d={ribbon.centreLine} fill="none" stroke="#F6F5F0" strokeWidth="2"
                  strokeDasharray="12 16" className="ribbon-flow" opacity="0.85" />
              </>)}
              {(() => { const p = pointAt(0); const q = pointAt(0.004);
                const dx = q.x - p.x, dy = q.y - p.y; const m = Math.hypot(dx, dy) || 1;
                const angle = Math.atan2(dy, dx) * 180 / Math.PI;
                const drs = ribbon ? ribbon.drsMid : pointAt(0.045);
                return (<g>
                  <g transform={`translate(${p.x},${p.y}) rotate(${angle})`}>
                    <rect x="-3" y="-17" width="6" height="34" fill="url(#checker)"
                      stroke="#141413" strokeWidth="0.8" />
                  </g>
                  <text x={Math.min(956, Math.max(24, drs.x))} y={Math.max(14, drs.y - 8)}
                    className="loom-drs-callout" textAnchor="middle">DRS</text>
                </g>); })()}
              {classification.filter((car) => !pinCodes.has(car.code)).map((car) => {
                const p = pointAt(car.dist);
                const dimmed = drag && loom && loom.projMap[car.code] !== undefined
                  && Math.abs(loom.projMap[car.code] - loom.rejoinDist) * BASE_LAP > 3.5;
                return (
                  <circle key={car.code} cx={p.x} cy={p.y - 4} r="4.6"
                    className="loom-puck"
                    fill={TEAM_COLORS[car.team] || "#848077"}
                    stroke="#FFFFFF" strokeWidth="1.4"
                    opacity={dimmed ? 0.2 : 1}
                    onMouseEnter={() => setHoverCode(car.code)}
                    onMouseLeave={() => setHoverCode(null)}>
                    <title>{car.code}</title>
                  </circle>
                );
              })}
              {hoverCar && !pinCodes.has(hoverCar.code) && (() => {
                const p = pointAt(hoverCar.dist);
                const pos = classification.indexOf(hoverCar) + 1;
                const gap = me ? (hoverCar.dist - me.dist) * BASE_LAP : 0;
                const label = `P${pos} · ${hoverCar.code} · ${hoverCar.compound}${hoverCar.tyreAge} · ${gap >= 0 ? "+" : ""}${gap.toFixed(1)}s`;
                const w = label.length * 7 + 16;
                const x = Math.min(980 - w / 2 - 4, Math.max(w / 2 + 4, p.x));
                const y = Math.max(24, p.y - 30);
                return (<g className="loom-hover-tag" pointerEvents="none">
                  <rect x={x - w / 2} y={y - 11} width={w} height="22" fill="#FFFFFF" stroke="#141413" />
                  <text x={x} y={y + 4} textAnchor="middle">{label}</text>
                </g>);
              })()}
              {drag && loom && ribbon && loom.rivalProjDist !== null
                && loom.undercutDelta !== null && Math.abs(loom.undercutDelta) < 6 && (() => {
                  const arcEnd = loom.rejoinDist + loom.undercutDelta / BASE_LAP;
                  const mid = pointAt((loom.rejoinDist + arcEnd) / 2);
                  const ahead = loom.undercutDelta >= 0;
                  const col = ahead ? "#1E5B3A" : "#C83E2B";
                  const label = ahead
                    ? `UNDERCUT +${loom.undercutDelta.toFixed(1)}s AHEAD EST`
                    : `TRAPPED ${loom.undercutDelta.toFixed(1)}s BEHIND ${loom.aheadCode || ""} EST`;
                  const w = label.length * 7.4 + 18;
                  const x = Math.min(980 - w / 2 - 4, Math.max(w / 2 + 4, mid.x));
                  const y = Math.max(26, mid.y - 58);
                  return (<g className="loom-gaparc" pointerEvents="none">
                    <path d={ribbon.arcPath(loom.rejoinDist, arcEnd)}
                      fill="none" stroke={col} strokeWidth="4" strokeDasharray="9 6"
                      strokeLinecap="round" opacity="0.95" />
                    <rect x={x - w / 2} y={y - 12} width={w} height="24"
                      fill="#FFFFFF" stroke={col} strokeWidth="1.6" />
                    <text x={x} y={y + 4.5} textAnchor="middle" fill={col}>{label}</text>
                  </g>);
                })()}
              {drag && loom && loom.rivalProjDist !== null && (() => {
                const p = pointAt(loom.rivalProjDist);
                return (<g className="loom-aiproj" pointerEvents="none">
                  <rect x={p.x - 7} y={p.y - 11} width="14" height="14"
                    transform={`rotate(45 ${p.x} ${p.y - 4})`}
                    fill="#141413" stroke="#FFFFFF" strokeWidth="1.6" />
                  <text x={p.x} y={p.y + 24} textAnchor="middle">AI PROJ</text>
                </g>);
              })()}
              {pins.map((pin) => {
                const isGhost = pin.kind === "ghost";
                const fill = pin.kind === "you" ? "#C83E2B"
                  : pin.kind === "ai" ? "#141413"
                  : pin.kind === "p1" ? "#FFFFFF"
                  : loom && loom.clear ? "#1E5B3A" : "#C83E2B";
                const dimmed = drag && pin.car && pin.kind === "p1" && loom
                  && loom.projMap[pin.car.code] !== undefined
                  && Math.abs(loom.projMap[pin.car.code] - loom.rejoinDist) * BASE_LAP > 3.5;
                return (
                  <g key={pin.kind} opacity={dimmed ? 0.2 : 1}>
                    {isGhost && (
                      <ellipse cx={pin.x} cy={pin.y + 2} rx="15" ry="6" fill="none"
                        stroke={fill} strokeWidth="2.4" strokeDasharray="5 4" />
                    )}
                    {pin.car && (
                      <circle cx={pin.x} cy={pin.y - 4} r="6"
                        fill={pin.kind === "you" ? "#C83E2B" : pin.kind === "ai" ? "#141413"
                          : TEAM_COLORS[pin.car.team] || "#848077"}
                        stroke="#FFFFFF" strokeWidth="1.6" />
                    )}
                    <line x1={pin.x} y1={pin.y - 8} x2={pin.svgPlateX} y2={pin.svgPlateY}
                      stroke={isGhost ? fill : "#141413"} strokeWidth="1.1"
                      strokeDasharray={isGhost ? "4 3" : "none"} />
                  </g>
                );
              })}
            </svg>
            <div className="loom-pinlayer" aria-hidden="true">
              {pins.map((pin) => {
                const dimmed = drag && pin.car && pin.kind === "p1" && loom
                  && loom.projMap[pin.car.code] !== undefined
                  && Math.abs(loom.projMap[pin.car.code] - loom.rejoinDist) * BASE_LAP > 3.5;
                return (
                  <span key={pin.kind}
                    className={`loom-htmlpin ${pin.kind}${pin.kind === "ghost" && loom && !loom.clear ? " trapped" : ""}${pin.kind === "you" && me && me.paceMode === "push" ? " pushing" : ""}`}
                    style={{ left: pin.plateX, top: pin.plateY, opacity: dimmed ? 0.2 : 1 }}>
                    {pin.label}
                  </span>
                );
              })}
            </div>

            {pitCar ? (
              <div className="loom-slip pit">
                <span className="loom-slip-bar" style={{ background: TEAM_COLORS[pitCar.team] || "#141413" }} />
                <strong>{pitCar.isUser ? "YOU" : "CURSIRA"} {pitCar.code} · PIT</strong>
                <span>LANE {pitCar.pitTimer.toFixed(1)}s EST</span>
                <span>{pitCar.compound}{pitCar.tyreAge} → {pitCar.pendingCompound || "?"}00</span>
              </div>
            ) : battleWithMe && phase === "racing" ? (
              <div className="loom-slip battle">
                <strong>[P{classification.indexOf(battleWithMe.a) + 1} {battleWithMe.a.code} {battleWithMe.a.compound}{battleWithMe.a.tyreAge}]</strong>
                <span>{battleWithMe.gap.toFixed(2)}s {gapAheadSec !== null && gapAheadSec < 1.5 ? "CLOSING" : "BATTLE"}</span>
                <strong>[P{classification.indexOf(battleWithMe.b) + 1} {battleWithMe.b.code} {battleWithMe.b.compound}{battleWithMe.b.tyreAge}]</strong>
                {gapAheadSec !== null && gapAheadSec < 1.0 && gapAheadSec > 0.25
                  ? <span className="loom-drs-armed">DRS ARMED</span> : null}
                <span className="bc-sectors" title="Sector estimate">
                  {(sectorColors[me.code] || []).map((col, sec) => (
                    <i key={sec} style={{ background: col === "#141413" ? "#7E22CE" : col }} />
                  ))}
                </span>
              </div>
            ) : fastest && phase === "racing" ? (
              <div className="loom-slip fastest">
                <strong>FASTEST LAP · {fastest.code}</strong>
                <span>{Math.floor(fastest.time / 60)}:{(fastest.time % 60).toFixed(3).padStart(6, "0")} · L{fastest.lap}</span>
              </div>
            ) : null}
          </section>

          <div className="loom-seam" role="button" tabIndex={0}
            aria-label="Cars around you, open full timing sheet"
            onClick={() => { setSheetTab("timing"); setShowSheet(true); }}
            onKeyDown={(e) => { if (e.key === "Enter") { setSheetTab("timing"); setShowSheet(true); } }}>
            {proxCars.map(({ car, pos }) => (
              <span key={car.code}
                className={`loom-chip${car.isUser ? " you" : car.isAI ? " ai" : ""}`}>
                <i className="loom-teamstripe" style={{ background: TEAM_COLORS[car.team] || "#848077" }} />
                P{pos} {car.code}
                <small>{car.pitTimer > 0 ? "PIT" : car.isUser ? "YOU"
                  : `${(car.dist - (me ? me.dist : 0)) * BASE_LAP >= 0 ? "+" : ""}${((car.dist - (me ? me.dist : 0)) * BASE_LAP).toFixed(1)}s`}</small>
                {compoundRing(car.compound, car.tyreAge)}
              </span>
            ))}
            {cursiraOutside && rival && (
              <span className="loom-chip ai pinned">
                <i className="loom-teamstripe" style={{ background: TEAM_COLORS[rival.team] || "#848077" }} />
                CURSIRA · P{aiPos} {rival.code}
                <small>{((rival.dist - (me ? me.dist : 0)) * BASE_LAP).toFixed(1)}s</small>
                {compoundRing(rival.compound, rival.tyreAge)}
              </span>
            )}
            <span className="loom-seam-hint">FIELD [TAB]</span>
          </div>

          <section className="loom-main" aria-label="Strategy loom">
            <div className="loom-tapewrap">
              <div className="loom-tape-head">
                <span className="loom-micro">STINT LOOM · LAP 1–{RACE_LAPS}</span>
                <span className="loom-tape-actions">
                  <button onClick={addStop} disabled={futureStops.length >= 3 || phase !== "racing"}>+ ADD STOP</button>
                  <button onClick={optimizePlan} disabled={!altBeatsCurrent || phase !== "racing"} title={altBeatsCurrent ? "Queue the best rated alternative plan EST" : "Current plan already rates best EST"}>OPTIMIZE</button>
                </span>
              </div>
              <div className="loom-tape" ref={tapeRef}>
                <div className="loom-track1">
                  {userSegments.map((seg, i) => {
                    const past = seg.to <= leaderLap;
                    const current = seg.from <= leaderLap && seg.to > leaderLap;
                    return (
                      <span key={i}
                        className={`loom-seg${past ? " past" : ""}${current ? " current" : ""}${(tapePct(seg.to + 1) - tapePct(seg.from)) < 13 ? " narrow" : ""}`}
                        style={{ left: tapeX(seg.from),
                          width: `${Math.max(1.5, tapePct(seg.to + 1) - tapePct(seg.from))}%` }}>
                        {compoundRing(seg.compound)}
                        <small className="loom-seg-long">{seg.compound === "S" ? "SOFT" : seg.compound === "M" ? "MEDIUM" : "HARD"} · {seg.laps} LAPS</small>
                        <small className="loom-seg-short">{seg.compound} · {seg.laps}L</small>
                      </span>
                    );
                  })}
                  <span className="loom-window" style={{ left: tapeX(windowLo),
                    width: `${Math.max(1, tapePct(windowHi) - tapePct(windowLo))}%` }}
                    title={`Optimal window L${windowLo}–L${windowHi} EST`} />
                  {cliffLap > leaderLap && cliffLap < RACE_LAPS && (
                    <span className="loom-danger" style={{ left: tapeX(cliffLap),
                      width: `${Math.max(0, tapePct(Math.min(RACE_LAPS, (activeStop ? activeStop.lap : cliffLap))) - tapePct(cliffLap))}%` }}
                      title={`Tyre cliff from L${cliffLap} EST`} />
                  )}
                  {scLaps.map((lap, i) => (
                    <span key={i} className="loom-scbands" style={{ left: tapeX(lap) }}
                      title={`Safety car lap ${lap}`} />
                  ))}
                  <span className="loom-seismo" aria-hidden="true">
                    {seismo.map((bar) => (
                      <i key={bar.lap}
                        className={bar.pastCliff && !bar.past ? "hot" : bar.past ? "past" : ""}
                        style={{ left: tapeX(bar.lap),
                          height: `${Math.max(4, Math.min(100, (bar.loss / 1.6) * 100))}%` }} />
                    ))}
                    <em className="loom-cliff-threshold" />
                  </span>
                  <span className="loom-cliff-label">CLIFF L{cliffLap} EST</span>
                  <span className="loom-progress" style={{ width: tapeX(leaderLap) }} />
                </div>
                <div className="loom-handles">
                  {futureStops.map((stop, idx) => (
                    <span key={idx} className="loom-handlewrap" style={{ left: tapeX(stop.lap), transform: `translateX(calc(-50% + ${idx === 0 ? nudge : 0}px))` }}>
                      {drag && drag.idx === idx && drag.detent && (
                        <small className="loom-detent">{drag.detent}</small>
                      )}
                      <button type="button"
                        className={`loom-handle${drag && drag.idx === idx ? " dragging" : ""}${planLegal ? "" : " illegal"}`}
                        aria-label={`Stop ${idx + 1}, lap ${stop.lap}, ${stop.compound}. Drag to move, click for compound.`}
                        onPointerDown={(e) => handleDown(e, idx)}
                        onPointerMove={handleMove}
                        onPointerUp={handleUp}
                        onKeyDown={(e) => {
                          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                          e.preventDefault();
                          const lap = Math.max(leaderLap + 1, Math.min(RACE_LAPS - 2,
                            stop.lap + (e.key === "ArrowRight" ? 1 : -1)));
                          const plan = futureStops.map((x, j) => j === idx ? { ...x, lap } : x);
                          commitFuture(plan);
                        }}>
                        <i className="loom-knurl" />
                        {compoundRing(stop.compound)}
                        <strong>L{stop.lap}</strong>
                        <i className="loom-knurl" />
                      </button>
                      {popover === idx && (
                        <span className="loom-popover" role="group" aria-label="Stop compound">
                          {["S", "M", "H"].map((c) => (
                            <button key={c} aria-pressed={stop.compound === c}
                              onClick={() => {
                                commitFuture(futureStops.map((x, j) => j === idx ? { ...x, compound: c } : x));
                                setPopover(null);
                              }}>{c}</button>
                          ))}
                          <button className="remove" onClick={() => {
                            commitFuture(futureStops.filter((_, j) => j !== idx));
                            setPopover(null);
                          }}>REMOVE</button>
                        </span>
                      )}
                    </span>
                  ))}
                  {futureStops.length === 0 && (
                    <span className="loom-nostop">NO STOP PLANNED · + ADD STOP</span>
                  )}
                </div>
                {drag && narrow && loom && (
                  <span className="loom-loupe" style={{ left: tapeX(pinLap) }}>
                    L{pinLap} · {pinCompound} · REJOIN P{loom.pos}{loom.clear ? " CLEAR" : ""} · {eptsDelta >= 0 ? "+" : ""}{eptsDelta.toFixed(1)} PTS EST
                  </span>
                )}
                <div className="loom-airail" aria-label="Cursira plan">
                  {aiSegments.map((seg, i) => (
                    <span key={i} className="loom-aiseg"
                      style={{ left: tapeX(seg.from),
                        width: `${Math.max(1.5, tapePct(seg.to + 1) - tapePct(seg.from))}%` }}>
                      <small>{i === 0 ? "AI · " : ""}{seg.compound}</small>
                    </span>
                  ))}
                  {aiPlan.map((stop, i) => (
                    <span key={i} className="loom-aimark" style={{ left: tapeX(stop.lap) }}
                      title={`Cursira L${stop.lap} ${stop.compound}`} />
                  ))}
                  {drag && nextAiStop && pinLap >= nextAiStop.lap - 2
                    && pinLap <= nextAiStop.lap - 1 && (
                    <span className="loom-aicovers" style={{ left: tapeX(nextAiStop.lap) }}>
                      AI COVERS L{nextAiStop.lap} EST
                    </span>
                  )}
                </div>
                <div className="loom-tape-marks" aria-hidden="true">
                  {[1, Math.round(RACE_LAPS * 0.25), Math.round(RACE_LAPS * 0.5),
                    Math.round(RACE_LAPS * 0.75), RACE_LAPS].map((lap) => (
                    <span key={lap} style={{ left: tapeX(lap) }}>L{lap}</span>
                  ))}
                </div>
              </div>
              <div className={`loom-consequence${drag ? " dragging" : ""}`}>
                <span>
                  {activeStop
                    ? `STOP 1: L${pinLap} → ${pinCompound === "S" ? "SOFT" : pinCompound === "M" ? "MEDIUM" : "HARD"}`
                    : "NO STOP"}
                  {loom ? ` · REJOIN P${loom.pos}${loom.clear ? " CLEAR" : ` +${loom.gapA !== null ? loom.gapA.toFixed(1) : "0.0"}s ${loom.aheadCode || ""}`} EST` : ""}
                  {loom && loom.vsRival !== null
                    ? ` · VS AI ${loom.vsRival >= 0 ? "+" : ""}${loom.vsRival.toFixed(1)}s EST` : ""}
                  {` · E[PTS] ${myEpts.pts.toFixed(1)} EST`}
                  {drag && Math.abs(eptsDelta) >= 0.05
                    ? ` (${eptsDelta >= 0 ? "+" : ""}${eptsDelta.toFixed(1)})` : ""}
                </span>
                <strong className={planLegal ? "legal-ok" : "legal-bad"}>
                  {planLegal ? "LEGALITY: 2-COMP MET" : "ILLEGAL: MUST USE 2 DRY COMPOUNDS"}
                </strong>
              </div>
            </div>

            <div className="loom-right">
              <div className="loom-delta" aria-label="Delta balance, you versus Cursira">
                <div className="loom-delta-top">
                  <span className="loom-delta-side you">
                    <small>YOU {userDriver} · WIN {winProb}%</small>
                    <strong>P{myPos} → P{myEpts.pos}</strong>
                    <small>{me ? <>{compoundRing(me.compound, me.tyreAge)} {tyrePct}% LIFE EST</> : null}</small>
                  </span>
                  <span className={`loom-delta-stamp${myEpts.pts >= aiEpts.pts ? " pos" : " neg"}`}>
                    {myEpts.pts >= aiEpts.pts ? "+" : ""}{(myEpts.pts - aiEpts.pts).toFixed(1)} PTS EST
                  </span>
                  <span className="loom-delta-side ai">
                    <small>CURSIRA {aiDriver} · WIN {100 - winProb}%</small>
                    <strong>P{aiPos} → P{aiProjPos}</strong>
                    <small>{rival ? <>{compoundRing(rival.compound, rival.tyreAge)} {rival.stops} STOP{rival.stops === 1 ? "" : "S"}</> : null}</small>
                  </span>
                </div>
                <div className="loom-fulcrum" role="img"
                  aria-label={`Expected points margin ${(myEpts.pts - aiEpts.pts).toFixed(1)}`}>
                  <span className="loom-fulcrum-scale left">-12 AI</span>
                  <span className="loom-fulcrum-track">
                    {(() => {
                      const margin = Math.max(-12, Math.min(12, myEpts.pts - aiEpts.pts));
                      const baseMargin = Math.max(-12, Math.min(12, baseEpts.pts - aiEpts.pts));
                      return (<>
                        <i className={margin >= 0 ? "fill-you" : "fill-ai"}
                          style={margin >= 0
                            ? { left: "50%", width: `${(margin / 12) * 50}%` }
                            : { right: "50%", width: `${(-margin / 12) * 50}%` }} />
                        <em className="loom-fulcrum-zero" />
                        {drag && <em className="loom-fulcrum-preview"
                          style={{ left: `${50 + (baseMargin / 12) * 50}%` }} />}
                      </>);
                    })()}
                  </span>
                  <span className="loom-fulcrum-scale right">+12 YOU</span>
                </div>
                <div className="loom-delta-foot">
                  E[PTS] YOU {myEpts.pts.toFixed(1)} · AI {aiEpts.pts.toFixed(1)} EST
                  {drag && Math.abs(eptsDelta) >= 0.05
                    ? ` · DRAG ${eptsDelta >= 0 ? "+" : ""}${eptsDelta.toFixed(1)}` : ""}
                </div>
              </div>
              <div className="loom-levers">
                <span className="loom-pace" role="group" aria-label="Pace mode">
                  {["conserve", "balanced", "push"].map((mode) => (
                    <button key={mode} className={`pace-${mode}`}
                      aria-pressed={me && me.paceMode === mode}
                      disabled={phase !== "racing" || paused} onClick={() => onSetPace(mode)}>
                      {PACE[mode].label}
                    </button>
                  ))}
                </span>
                <span className="loom-boxbar">
                  <span className="loom-boxcomp" role="group" aria-label="Box compound">
                    {["S", "M", "H"].map((c) => (
                      <button key={c} aria-pressed={boxCompound === c}
                        onClick={() => setBoxCompound(c)}>{c}</button>
                    ))}
                  </span>
                  <button className={`loom-boxbtn${boxArmed ? " armed" : ""}`}
                    disabled={phase !== "racing" || (me && me.pitTimer > 0)}
                    onClick={armBox}>
                    {boxArmed ? `BOX ARMED (L${boxArmed} · ${boxCompound}) — CANCEL` : "BOX THIS LAP"}
                  </button>
                </span>
              </div>
            </div>
          </section>

          {showSheet && (
            <div className="loom-scrim" onClick={() => setShowSheet(false)}>
              <aside className="loom-sheet" aria-label="Timing sheet and engineer log"
                onClick={(e) => e.stopPropagation()}>
                <div className="loom-sheet-tabs" role="tablist">
                  <button role="tab" aria-selected={sheetTab === "timing"}
                    onClick={() => setSheetTab("timing")}>22-CAR TIMING</button>
                  <button role="tab" aria-selected={sheetTab === "log"}
                    onClick={() => setSheetTab("log")}>ENGINEER LOG</button>
                  <button className="loom-sheet-close" onClick={() => setShowSheet(false)}>×</button>
                </div>
                {sheetTab === "timing" ? (<>
                  <div className="bc-tower-head">
                    <span>TIMING · <span title="Sector colours are estimated from pace and tyre state">SEC EST</span></span>
                    <button onClick={() => setGapMode(gapMode === "INT" ? "GAP" : "INT")}>{gapMode}</button>
                  </div>
                  <div className="bc-rows loom-rows">
                    {classification.map((car, i) => {
                      const intGap = i === 0 ? null
                        : (classification[i - 1].dist - car.dist) * BASE_LAP;
                      const leadGap = (leaderDist - car.dist) * BASE_LAP;
                      return (
                        <div key={car.code}
                          className={`bc-row loom-row${car.isUser ? " you" : car.isAI ? " ai" : ""}`}>
                          <span className="bc-pos">{i + 1}</span>
                          <span className="bc-teamstripe" style={{ background: TEAM_COLORS[car.team] || "#848077" }} />
                          <span className="bc-code">{car.code}</span>
                          <span className="bc-sectors" title="Sector estimate">
                            {(sectorColors[car.code] || []).map((col, sec) => (
                              <i key={sec} style={{ background: col === "#141413" ? "#7E22CE" : col }} />
                            ))}
                          </span>
                          <span className="bc-gap">
                            {car.pitTimer > 0 ? "PIT"
                              : i === 0 ? "LEADER"
                              : `+${(gapMode === "INT" ? intGap : leadGap).toFixed(1)}`}
                          </span>
                          {compoundRing(car.compound, car.tyreAge)}
                          {car.pitTimer > 0
                            ? <span className="bc-pitpip" />
                            : intGap !== null && intGap < 1.0 && leaderLap > 2
                              ? <span className="bc-drs">DRS</span>
                              : <span />}
                        </div>
                      );
                    })}
                  </div>
                  <p className="loom-sheet-note">EST readouts from sim state, not measured telemetry. AIR {airTemp.toFixed(1)}°C · TRK {trkTemp.toFixed(1)}°C · HUM {humidity}% · FUEL {fuelKg.toFixed(1)} kg EST · ERS {ersPct}% EST</p>
                </>) : (
                  <div className="loom-loglist">
                    {log.map((msg, i) => (
                      <p key={i} className={i === 0 ? "new" : ""}>{msg}</p>
                    ))}
                  </div>
                )}
              </aside>
            </div>
          )}

          {phase === "finished" && me && rival && (
            <div className="loom-result panel">
              <h2 className="pg-title">
                {myPos < aiPos
                  ? "You beat the Cursira strategist."
                  : myPos === aiPos
                    ? "Dead heat with Cursira."
                    : "Cursira strategist wins this one."}
              </h2>
              <p className="sub">
                {userDriver} finished P{myPos} ({POINTS[myPos - 1] || 0} pts, {me.stops} stops).
                {" "}{aiDriver} under Cursira finished P{aiPos} ({POINTS[aiPos - 1] || 0} pts, {rival.stops} stops).
                {me.usedCompounds.size < 2
                  ? " Warning: you used only one compound, real F1 would disqualify that."
                  : ""}
              </p>
              <button className="cta pg-start" onClick={() => onReset()}>
                Race again
              </button>
            </div>
          )}
        </div>
  );
}
