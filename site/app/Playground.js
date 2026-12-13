"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CIRCUITS } from "./circuits";

// Cursira Playground: you are the race strategist. Pick a driver, call the
// pit stops and pace mode, and race the full 58 laps against the Cursira
// strategist controlling your rival. Simplified simulation using PitWall
// style parameters: compound offsets and degradation, fuel burn, dirty
// air, overtake difficulty, pit loss and safety cars.

const GRID = [
  ["VER", "Max Verstappen", "Red Bull Racing", 0.0],
  ["PIA", "Oscar Piastri", "McLaren", 0.06],
  ["NOR", "Lando Norris", "McLaren", 0.1],
  ["ANT", "Kimi Antonelli", "Mercedes", 0.16],
  ["RUS", "George Russell", "Mercedes", 0.2],
  ["LEC", "Charles Leclerc", "Ferrari", 0.28],
  ["HAM", "Lewis Hamilton", "Ferrari", 0.34],
  ["HAD", "Isack Hadjar", "Red Bull Racing", 0.48],
  ["GAS", "Pierre Gasly", "Alpine", 0.62],
  ["ALO", "Fernando Alonso", "Aston Martin", 0.68],
  ["SAI", "Carlos Sainz", "Williams", 0.74],
  ["ALB", "Alexander Albon", "Williams", 0.8],
  ["HUL", "Nico Hulkenberg", "Audi", 0.86],
  ["BEA", "Oliver Bearman", "Haas F1 Team", 0.92],
  ["LAW", "Liam Lawson", "Racing Bulls", 0.98],
  ["COL", "Franco Colapinto", "Alpine", 1.04],
  ["STR", "Lance Stroll", "Aston Martin", 1.1],
  ["BOR", "Gabriel Bortoleto", "Audi", 1.16],
  ["CAM", "Rafael Camara", "Haas F1 Team", 1.22],
  ["LIN", "Arvid Lindblad", "Racing Bulls", 1.28],
  ["PER", "Sergio Perez", "Cadillac", 1.4],
  ["BOT", "Valtteri Bottas", "Cadillac", 1.46],
];
const TYRE = {
  S: { offset: -0.9, deg: 0.085, cliff: 16, cliffLoss: 0.55 },
  M: { offset: -0.45, deg: 0.055, cliff: 24, cliffLoss: 0.45 },
  H: { offset: 0.0, deg: 0.035, cliff: 34, cliffLoss: 0.35 },
};
// Race parameters come from the selected circuit.
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const PACE = {
  push: { delta: -0.38, degMult: 1.65, label: "PUSH" },
  balanced: { delta: 0, degMult: 1.0, label: "BALANCED" },
  conserve: { delta: 0.34, degMult: 0.52, label: "CONSERVE" },
};

function freshCars(userDriver, aiDriver, userCompound) {
  return GRID.map(([code, name, team, pace], i) => {
    const isUser = code === userDriver;
    const isAI = code === aiDriver;
    const startCompound = isUser
      ? userCompound
      : isAI
        ? "M"
        : i % 5 === 3
          ? "H"
          : i % 3 === 2
            ? "S"
            : "M";
    return {
      code, name, team, pace,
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
      plan: isAI ? [17, 36] : [16 + (i % 7), 34 + (i % 9)],
    };
  });
}

export default function Playground() {
  const [userDriver, setUserDriver] = useState("VER");
  const [circuitId, setCircuitId] = useState("ae-2009");
  const circuit = CIRCUITS.find((c) => c.id === circuitId) || CIRCUITS[0];
  const RACE_LAPS = circuit.laps;
  const BASE_LAP = circuit.baseLap;
  const PIT_LOSS = circuit.pitLoss;
  const [startCompound, setStartCompound] = useState("M");
  const [phase, setPhase] = useState("setup"); // setup | lights | racing | finished
  const [lights, setLights] = useState(0);
  const [speed, setSpeed] = useState(8); // sim seconds per real second
  const [cars, setCars] = useState([]);
  const [clock, setClock] = useState(0);
  const [log, setLog] = useState([]);
  const [sc, setSc] = useState(0); // safety car seconds remaining
  const [userPlan, setUserPlan] = useState([
    { lap: 18, compound: "M" },
    { lap: 38, compound: "S" },
  ]);
  const stateRef = useRef(null);
  const aiDriver = userDriver === "VER" ? "PIA" : "VER";
  const aiPlan = useMemo(() => {
    const laps = circuit.laps;
    const deg = circuit.degFactor;
    if (deg > 1.1 || laps > 66) {
      return [
        { lap: Math.round(laps * 0.3), compound: "M" },
        { lap: Math.round(laps * 0.62), compound: "S" },
      ];
    }
    if (circuit.overtake < 0.3) {
      return [{ lap: Math.round(laps * 0.45), compound: "H" }];
    }
    return [
      { lap: Math.round(laps * 0.34), compound: "H" },
      { lap: Math.round(laps * 0.68), compound: "S" },
    ];
  }, [circuit]);

  const leaderLap = cars.length
    ? Math.min(RACE_LAPS, Math.floor(Math.max(...cars.map((c) => c.dist))) + 1)
    : 0;

  function startRace() {
    const fresh = freshCars(userDriver, aiDriver, startCompound);
    const aiCar = fresh.find((c) => c.isAI);
    aiCar.plan = aiPlan.map((p) => p.lap);
    aiCar.planCompounds = Object.fromEntries(aiPlan.map((p) => [p.lap, p.compound]));
    stateRef.current = { cars: fresh, clock: 0, sc: 0, scChecked: new Set(),
      userPlan: [...userPlan].sort((a, b) => a.lap - b.lap), userPlanDone: new Set() };
    setCars(fresh);
    setClock(0);
    setSc(0);
    setLog([`Formation complete. You are on the pit wall for ${userDriver}. Cursira strategist controls ${aiDriver}.`]);
    setPhase("lights");
    setLights(0);
  }

  useEffect(() => {
    if (phase !== "lights") return;
    if (lights < 5) {
      const id = setTimeout(() => setLights(lights + 1), 650);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => {
      setPhase("racing");
      setLog((l) => ["Lights out. Race live.", ...l]);
    }, 500 + Math.random() * 900);
    return () => clearTimeout(id);
  }, [phase, lights]);

  function addLog(msg) {
    setLog((l) => [msg, ...l].slice(0, 30));
  }

  function pitNow(compound) {
    const st = stateRef.current;
    if (!st || phase !== "racing") return;
    const me = st.cars.find((c) => c.isUser);
    if (me.pitTimer > 0 || me.finished) return;
    me.pendingCompound = compound;
    me.pitTimer = PIT_LOSS;
    addLog(`Lap ${Math.floor(me.dist) + 1}: YOU call BOX, ${compound === "S" ? "Soft" : compound === "M" ? "Medium" : "Hard"} tyres ready.`);
  }

  function setPace(mode) {
    const st = stateRef.current;
    if (!st) return;
    const me = st.cars.find((c) => c.isUser);
    me.paceMode = mode;
    setCars([...st.cars]);
    addLog(`Lap ${Math.floor(me.dist) + 1}: YOU set pace ${PACE[mode].label}.`);
  }

  useEffect(() => {
    if (phase !== "racing") return;
    const id = setInterval(() => {
      const st = stateRef.current;
      if (!st) return;
      const dt = speed * 0.1; // sim seconds per tick
      st.clock += dt;
      const lapNow = Math.floor(Math.max(...st.cars.map((c) => c.dist))) + 1;

      // Safety car: small chance once per lap window
      if (st.sc > 0) st.sc = Math.max(0, st.sc - dt);
      else if (lapNow > 4 && lapNow < 52 && !st.scChecked.has(lapNow)) {
        st.scChecked.add(lapNow);
        if (Math.random() < 0.035) {
          st.sc = 150 + Math.random() * 90;
          addLog(`Lap ${lapNow}: SAFETY CAR. Field bunches up. Pit loss is cheaper now.`);
        }
      }
      const underSC = st.sc > 0;

      const sorted = [...st.cars].sort((a, b) => b.dist - a.dist);
      const gapAhead = new Map();
      sorted.forEach((c, i) => {
        gapAhead.set(c.code, i === 0 ? 99 : (sorted[i - 1].dist - c.dist) * BASE_LAP);
      });

      for (const car of st.cars) {
        if (car.finished) continue;
        const lap = Math.floor(car.dist) + 1;
        if (car.isUser && car.pitTimer <= 0 && phase === "racing") {
          const plannedStop = st.userPlan.find(
            (p) => p.lap === lap && !st.userPlanDone.has(p.lap));
          if (plannedStop) {
            st.userPlanDone.add(plannedStop.lap);
            car.pendingCompound = plannedStop.compound;
            car.pitTimer = PIT_LOSS * (underSC ? 0.55 : 1);
            addLog(`Lap ${lap}: your planned stop executes. BOX, ${plannedStop.compound === "S" ? "Soft" : plannedStop.compound === "M" ? "Medium" : "Hard"}.`);
          }
        }
        // AI strategist and field strategy
        if (!car.isUser && car.pitTimer <= 0 && !underSC) {
          const tyre = TYRE[car.compound];
          const wornOut = car.tyreAge > tyre.cliff + 4;
          const planned = car.plan.includes(lap) && car.lapCounted < lap;
          if ((planned || wornOut) && lap < RACE_LAPS - 6) {
            const remaining = RACE_LAPS - lap;
            const next = (car.planCompounds && car.planCompounds[lap]) || (remaining > 26 ? "M" : "S");
            car.pendingCompound = next;
            car.pitTimer = PIT_LOSS * (underSC ? 0.55 : 1);
            car.lapCounted = lap;
            if (car.isAI) addLog(`Lap ${lap}: Cursira strategist calls ${car.code} BOX for ${next === "S" ? "Soft" : "Medium"}.`);
          }
        }
        if (underSC && car.isAI && car.pitTimer <= 0 && car.tyreAge > 14 && lap < RACE_LAPS - 10 && car.lapCounted < lap) {
          car.pendingCompound = "S";
          car.pitTimer = PIT_LOSS * 0.55;
          car.lapCounted = lap;
          addLog(`Lap ${lap}: Cursira strategist takes the cheap stop under safety car. ${car.code} BOX, Soft.`);
        }
        // AI pace management
        if (car.isAI) {
          const tyre = TYRE[car.compound];
          car.paceMode = car.tyreAge > tyre.cliff - 3 ? "conserve" : gapAhead.get(car.code) < 1.6 ? "push" : "balanced";
        }

        if (car.pitTimer > 0) {
          car.pitTimer -= dt;
          car.dist += (dt / BASE_LAP) * 0.22; // pit lane crawl
          if (car.pitTimer <= 0 && car.pendingCompound) {
            car.compound = car.pendingCompound;
            car.usedCompounds.add(car.compound);
            car.tyreAge = 0;
            car.wear = 0;
            car.stops += 1;
            car.pendingCompound = null;
            if (car.isUser) addLog(`Lap ${lap}: ${car.code} rejoins on fresh ${car.compound === "S" ? "Soft" : car.compound === "M" ? "Medium" : "Hard"} tyres.`);
          }
          continue;
        }

        const tyre = TYRE[car.compound];
        const paceMode = PACE[car.paceMode] || PACE.balanced;
        const fuelGain = -0.055 * Math.max(0, lap - 1); // car gets lighter
        const cliffExtra = car.tyreAge > tyre.cliff
          ? tyre.cliffLoss * (car.tyreAge - tyre.cliff) * 0.35
          : 0;
        const gap = gapAhead.get(car.code);
        const dirtyAir = (gap < 1.2 ? 0.42 : gap < 2.0 ? 0.18 : 0) * (1.25 - circuit.overtake);
        const drs = gap < 1.0 && gap > 0.25 ? -0.28 * circuit.overtake : 0;
        let lapTime = BASE_LAP + car.pace + tyre.offset
          + tyre.deg * circuit.degFactor * car.wear + cliffExtra + fuelGain
          + paceMode.delta + dirtyAir + drs
          + (Math.random() - 0.5) * 0.22;
        if (underSC) lapTime = BASE_LAP * 1.45;
        const prevLap = Math.floor(car.dist);
        car.dist += dt / lapTime;
        car.wear += (dt / lapTime) * paceMode.degMult;
        if (Math.floor(car.dist) > prevLap) {
          car.tyreAge += 1;
          car.lastLap = lapTime;
          if (car.dist >= RACE_LAPS && !car.finished) {
            car.finished = true;
            car.finishTime = st.clock;
            if (car.isUser) addLog(`${car.code} takes the chequered flag.`);
          }
        }
      }

      // Safety car bunching: compress gaps toward leader
      if (underSC) {
        const lead = Math.max(...st.cars.map((c) => c.dist));
        for (const car of st.cars) {
          if (car.finished || car.pitTimer > 0) continue;
          const target = lead - (sorted.indexOf(car)) * 0.008;
          if (car.dist < target) car.dist += Math.min(target - car.dist, dt / BASE_LAP * 0.6);
        }
      }

      setCars([...st.cars]);
      setClock(st.clock);
      setSc(st.sc);
      const user = st.cars.find((c) => c.isUser);
      const ai = st.cars.find((c) => c.isAI);
      if (user.finished && ai.finished) {
        // let the rest finish instantly for classification
        for (const car of st.cars) {
          if (!car.finished) {
            car.finished = true;
            car.finishTime = st.clock + (RACE_LAPS - car.dist) * BASE_LAP;
          }
        }
        setCars([...st.cars]);
        setPhase("finished");
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, speed]);

  const classification = useMemo(
    () => [...cars].sort((a, b) => b.dist - a.dist),
    [cars]);
  const me = cars.find((c) => c.isUser);
  const rival = cars.find((c) => c.isAI);
  const myPos = me ? classification.indexOf(me) + 1 : null;
  const aiPos = rival ? classification.indexOf(rival) + 1 : null;
  const leaderDist = cars.length ? Math.max(...cars.map((c) => c.dist)) : 0;

  // Circuit path (stylised Yas Marina inspired loop) for the live map.
  const circuitPath = circuit.path;
  const pathRef = useRef(null);
  const [pathLen, setPathLen] = useState(0);
  useEffect(() => {
    if (pathRef.current) setPathLen(pathRef.current.getTotalLength());
  }, [phase, circuitId, cars.length]);
  const pointAt = (frac) => {
    if (!pathRef.current || !pathLen) return { x: 60, y: 150 };
    const p = pathRef.current.getPointAtLength(((frac % 1) + 1) % 1 * pathLen);
    return { x: p.x, y: p.y };
  };

  return (
    <div className="playground">
      {phase === "setup" && (
        <div className="pg-setup panel">
          <h2 className="pg-title">You are the race strategist</h2>
          <p className="sub">
            Pick your driver and starting tyre. You call every pit stop and
            pace mode across the full race distance. The Cursira strategist controls your
            rival. Beat it.
          </p>
          <div className="label">Circuit · {CIRCUITS.length} real F1 tracks</div>
          <div className="pg-circuits">
            {CIRCUITS.map((c) => (
              <button key={c.id}
                className={circuitId === c.id ? "pg-circuit picked" : "pg-circuit"}
                onClick={() => setCircuitId(c.id)}>
                <svg viewBox="0 0 520 310" width="100%" aria-hidden="true">
                  <path d={c.path} fill="none" stroke="currentColor" strokeWidth="10" strokeLinejoin="round" />
                </svg>
                <strong>{c.location}</strong>
                <small>{c.name} · {c.laps} laps{c.current ? "" : " · historic"}</small>
              </button>
            ))}
          </div>
          <div className="label" style={{ marginTop: 16 }}>Your driver</div>
          <div className="pg-drivers">
            {GRID.map(([code, name, team]) => (
              <button key={code}
                className={userDriver === code ? "pg-driver picked" : "pg-driver"}
                onClick={() => setUserDriver(code)}>
                <strong>{code}</strong>
                <span>{name}</span>
                <small>{team}</small>
              </button>
            ))}
          </div>
          <div className="label" style={{ marginTop: 16 }}>Starting tyre</div>
          <div className="presets">
            {["S", "M", "H"].map((c) => (
              <button key={c} aria-pressed={startCompound === c}
                onClick={() => setStartCompound(c)}>
                {c === "S" ? "Soft · fast, wears out" : c === "M" ? "Medium · balanced" : "Hard · slow, lasts"}
              </button>
            ))}
          </div>
          <div className="pg-plans">
            <div className="panel pg-plan">
              <div className="label">Your strategy · {userDriver}</div>
              <p className="note">Start on {startCompound === "S" ? "Soft" : startCompound === "M" ? "Medium" : "Hard"}. Planned stops execute automatically, you can still override live.</p>
              {userPlan.map((stop, i) => (
                <div className="pg-planrow" key={i}>
                  <span>Stop {i + 1} · lap</span>
                  <input type="number" min="2" max={circuit.laps - 2} value={stop.lap}
                    onChange={(e) => setUserPlan(userPlan.map((p, j) =>
                      j === i ? { ...p, lap: Number(e.target.value) } : p))} />
                  <span>for</span>
                  {["S", "M", "H"].map((c) => (
                    <button key={c} aria-pressed={stop.compound === c}
                      onClick={() => setUserPlan(userPlan.map((p, j) =>
                        j === i ? { ...p, compound: c } : p))}>{c}</button>
                  ))}
                  <button aria-label="Remove stop"
                    onClick={() => setUserPlan(userPlan.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
              {userPlan.length < 3 && (
                <button onClick={() => setUserPlan([...userPlan,
                  { lap: Math.min(circuit.laps - 5, (userPlan[userPlan.length - 1]?.lap || 15) + 18), compound: "S" }])}>
                  + Add stop
                </button>
              )}
              <p className="note">
                Stints: {startCompound}
                {[...userPlan].sort((a, b) => a.lap - b.lap).map((p) => ` → L${p.lap} ${p.compound}`).join("")}
                {" "}· {userPlan.length} stop{userPlan.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="panel pg-plan pg-plan-ai">
              <div className="label">Cursira strategist · {aiDriver}</div>
              <p className="note">Its plan for {circuit.location}, shown before lights out. It adapts live to safety cars and tyre wear.</p>
              <div className="pg-planrow"><span>Start</span><strong>Medium</strong></div>
              {aiPlan.map((stop, i) => (
                <div className="pg-planrow" key={i}>
                  <span>Stop {i + 1} · lap {stop.lap} for</span>
                  <strong>{stop.compound === "S" ? "Soft" : stop.compound === "M" ? "Medium" : "Hard"}</strong>
                </div>
              ))}
              <p className="note">
                Why: {circuit.degFactor > 1.1
                  ? "high tyre degradation here, so Cursira splits the race into three stints and attacks late on Softs."
                  : circuit.overtake < 0.3
                    ? "overtaking is near impossible here, so Cursira protects track position with one stop."
                    : "balanced degradation, so Cursira runs long on Hards and finishes fast on Softs."}
              </p>
            </div>
          </div>
          <p className="note">
            Rival controlled by Cursira: <strong style={{ color: "#e6eaf0" }}>{aiDriver}</strong>.
            Two compounds must be used in the race, like real F1.
          </p>
          <button className="cta pg-start" onClick={startRace}>
            Start race
          </button>
        </div>
      )}

      {phase !== "setup" && (
        <>
          <div className="pg-head">
            <span className="lapread">Lap {Math.min(leaderLap, RACE_LAPS)}<span className="note"> / {RACE_LAPS}</span></span>
            {sc > 0 && <span className="pg-sc">SAFETY CAR</span>}
            {phase === "lights" && (
              <span className="pg-lights" aria-label="Start lights">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={i < lights ? "light on" : "light"} />
                ))}
              </span>
            )}
            <span className="note">You: {userDriver} P{myPos} · Cursira: {aiDriver} P{aiPos}</span>
            <span className="pg-speed">
              {[2, 8, 20].map((s) => (
                <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                  {s === 2 ? "1x" : s === 8 ? "4x" : "10x"}
                </button>
              ))}
            </span>
          </div>

          <div className="pg-grid">
            <div className="panel pg-map">
              <svg viewBox={circuit.viewBox} width="100%" role="img" aria-label="Live circuit map">
                {/* kerbs */}
                <path d={circuitPath} fill="none" stroke="#e6eaf0" strokeWidth="17" strokeLinejoin="round" strokeDasharray="10 10" opacity="0.55" />
                <path d={circuitPath} fill="none" stroke="#c8102e" strokeWidth="17" strokeLinejoin="round" strokeDasharray="10 10" strokeDashoffset="10" opacity="0.75" />
                {/* asphalt */}
                <path d={circuitPath} fill="none" stroke="#1a2029" strokeWidth="13" strokeLinejoin="round" />
                <path d={circuitPath} fill="none" stroke="#12161c" strokeWidth="11" strokeLinejoin="round" />
                {/* racing line */}
                <path ref={pathRef} d={circuitPath} fill="none" stroke="#46536a" strokeWidth="1.6" strokeDasharray="7 6" />
                {/* start/finish */}
                {(() => { const p = pointAt(0); const q = pointAt(0.004);
                  const dx = q.x - p.x, dy = q.y - p.y; const m = Math.hypot(dx, dy) || 1;
                  const nx = -dy / m, ny = dx / m;
                  return <line x1={p.x - nx * 9} y1={p.y - ny * 9} x2={p.x + nx * 9} y2={p.y + ny * 9}
                    stroke="#ffffff" strokeWidth="3" />; })()}
                <text x={Number(circuit.viewBox.split(" ")[0]) + 8} y={Number(circuit.viewBox.split(" ")[1]) + 20} fontSize="13" fontWeight="800" fill="#e6eaf0">
                  {circuit.location}
                </text>
                <text x={Number(circuit.viewBox.split(" ")[0]) + 8} y={Number(circuit.viewBox.split(" ")[1]) + 37} fontSize="10.5" fill="#7d8a99">
                  {circuit.name} · {circuit.laps} laps
                </text>
                {(() => {
                  // Label positions with collision relaxation so bunched
                  // cars keep readable names.
                  const items = classification.map((car, i) => {
                    const p = pointAt(car.dist);
                    const q = pointAt(car.dist + 0.004);
                    const angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
                    const isFocus = car.isUser || car.isAI;
                    const color = car.isUser ? "#2ee06f" : car.isAI ? "#ff8000" : "#c6d0dc";
                    let ox = p.x - 260, oy = p.y - 155;
                    const om = Math.hypot(ox, oy) || 1;
                    const depth = isFocus ? 18 : 14 + (i % 3) * 6;
                    return { car, p, angle, isFocus, color,
                      lx: p.x + (ox / om) * depth, ly: p.y + (oy / om) * depth };
                  });
                  for (let iter = 0; iter < 140; iter++) {
                    for (let i = 0; i < items.length; i++) {
                      for (let j = i + 1; j < items.length; j++) {
                        const A = items[i], B = items[j];
                        const dx = B.lx - A.lx, dy = B.ly - A.ly;
                        if (Math.abs(dx) < 38 && Math.abs(dy) < 15) {
                          const pushY = (15 - Math.abs(dy)) / 2 + 0.5;
                          const pushX = (38 - Math.abs(dx)) / 4 + 0.3;
                          const dirY = dy >= 0 ? 1 : -1;
                          const dirX = dx >= 0 ? 1 : -1;
                          if (!A.isFocus) { A.ly -= pushY * dirY; A.lx -= pushX * dirX; }
                          if (!B.isFocus) { B.ly += pushY * dirY; B.lx += pushX * dirX; }
                          if (A.isFocus && B.isFocus) { A.ly -= pushY * dirY; B.ly += pushY * dirY; }
                        }
                      }
                    }
                  }
                  return [...items].sort((u, v) => (u.isFocus ? 1 : 0) - (v.isFocus ? 1 : 0)).map(({ car, p, angle, isFocus, color, lx, ly }) => (
                    <g key={car.code}>
                      {(isFocus || car.code === classification[0].code) && (
                        <line x1={p.x} y1={p.y} x2={lx} y2={ly}
                          stroke={color} strokeWidth="0.8" opacity="0.5" />
                      )}
                      <g transform={`translate(${p.x},${p.y}) rotate(${angle})`}>
                        <rect x="-7" y="-3" width="14" height="6" rx="2.5"
                          fill={color} stroke="#0b0d10" strokeWidth="1.2" />
                        <rect x="-2" y="-4.6" width="3.4" height="9.2" rx="1"
                          fill={color} stroke="#0b0d10" strokeWidth="0.8" opacity="0.9" />
                      </g>
                      {(isFocus || car.code === classification[0].code) && (
                        <>
                          <rect x={lx - 18} y={ly - 8} width="36" height="15" rx="3"
                            fill="#0b0d10" opacity="0.88" />
                          <text x={lx} y={ly + 3.5} fontSize="11.5"
                            fontWeight="800" textAnchor="middle" fill={color}>
                            {car.code}
                          </text>
                        </>
                      )}
                    </g>
                  ));
                })()}
              </svg>
              <p className="note">
                <span style={{ color: "#2ee06f", fontWeight: 800 }}>●</span> your driver{" "}
                <span style={{ color: "#ff8000", fontWeight: 800 }}>●</span> Cursira strategist{" "}
                <span style={{ color: "#9aa7b5", fontWeight: 800 }}>●</span> field
              </p>
              <div className="pg-log">
                {log.slice(0, 7).map((m, i) => (
                  <div key={i} className={i === 0 ? "pg-log-new" : ""}>{m}</div>
                ))}
              </div>
            </div>

            <div>
              <div className="panel pg-controls pg-live-ai">
                <div className="label">Cursira strategist live · {aiDriver}</div>
                {rival && (
                  <p className="note" style={{ margin: "6px 0 0" }}>
                    P{aiPos} · {rival.compound} tyre, {rival.tyreAge} lap{rival.tyreAge === 1 ? "" : "s"} old ·{" "}
                    pace {PACE[rival.paceMode].label} · {rival.stops} stop{rival.stops === 1 ? "" : "s"}
                    {rival.pitTimer > 0 ? " · IN PIT LANE" : ""}
                    <br />
                    Plan: M{aiPlan.map((p) => ` → L${p.lap} ${p.compound}`).join("")}
                    {(() => {
                      const next = aiPlan.find((p) => p.lap > leaderLap);
                      return next
                        ? ` · next stop lap ${next.lap} for ${next.compound}`
                        : " · no more planned stops";
                    })()}
                  </p>
                )}
              </div>
              <div className="panel pg-controls">
                <div className="label">Your call · {userDriver}</div>
                {me && (
                  <p className="note" style={{ margin: "6px 0 10px" }}>
                    P{myPos} · {me.compound} tyre, {me.tyreAge} lap{me.tyreAge === 1 ? "" : "s"} old ·{" "}
                    {me.stops} stop{me.stops === 1 ? "" : "s"} · pace {PACE[me.paceMode].label}
                    {me.pitTimer > 0 ? " · IN PIT LANE" : ""}
                  </p>
                )}
                <div className="pg-btnrow">
                  <button className="pg-box" disabled={phase !== "racing" || (me && me.pitTimer > 0)}
                    onClick={() => pitNow("S")}>BOX · Soft</button>
                  <button className="pg-box" disabled={phase !== "racing" || (me && me.pitTimer > 0)}
                    onClick={() => pitNow("M")}>BOX · Medium</button>
                  <button className="pg-box" disabled={phase !== "racing" || (me && me.pitTimer > 0)}
                    onClick={() => pitNow("H")}>BOX · Hard</button>
                </div>
                <div className="label" style={{ marginTop: 14 }}>Pace mode</div>
                <div className="pg-btnrow">
                  {Object.keys(PACE).map((mode) => (
                    <button key={mode} aria-pressed={me && me.paceMode === mode}
                      disabled={phase !== "racing"} onClick={() => setPace(mode)}>
                      {PACE[mode].label}
                    </button>
                  ))}
                </div>
                <p className="note">
                  Push is faster but eats the tyre. Conserve saves it for later.
                  Pit stop costs about {PIT_LOSS}s, less under safety car.
                </p>
              </div>

              <div className="panel pg-tower">
                <div className="label">Live timing</div>
                <table className="tower">
                  <tbody>
                    {classification.map((car, i) => (
                      <tr key={car.code}
                        className={`${car.isUser ? "pg-you" : car.isAI ? "pg-ai" : ""}`}>
                        <td>{i + 1}</td>
                        <td><span className="drv">{car.code}</span></td>
                        <td><span className={`comp comp-${car.compound}`}>{car.compound}</span> {car.tyreAge}L</td>
                        <td>{i === 0 ? "leader" : `+${((leaderDist - car.dist) * BASE_LAP).toFixed(1)}`}</td>
                        <td>{car.stops} stop{car.stops === 1 ? "" : "s"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {phase === "finished" && me && rival && (
            <div className="panel pg-result">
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
              <button className="cta pg-start" onClick={() => setPhase("setup")}>
                Race again
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
