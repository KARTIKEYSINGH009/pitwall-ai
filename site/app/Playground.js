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
const TYRE = {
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
const PACE = {
  push: { delta: -0.34, degMult: 1.85, label: "PUSH" },
  balanced: { delta: 0, degMult: 1.0, label: "BALANCED" },
  conserve: { delta: 0.28, degMult: 0.6, label: "CONSERVE" },
};
// Pit lane crawl is 0.22x race speed, so lane time = loss / (1 - 0.22)
// for the full pit loss to actually be lost. Small stop-time variance.
function pitLaneTime(pitLoss, underSC) {
  return ((pitLoss + (Math.random() - 0.5) * 3) / 0.78) * (underSC ? 0.55 : 1);
}

function freshCars(userDriver, aiDriver, userCompound, raceLaps) {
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
  const [paused, setPaused] = useState(false);
  const [cars, setCars] = useState([]);
  const [clock, setClock] = useState(0);
  const [log, setLog] = useState([]);
  const [sc, setSc] = useState(0); // safety car seconds remaining
  const [gapMode, setGapMode] = useState("INT");
  const [fastest, setFastest] = useState(null); // {code, time, lap}
  const fastestRef = useRef(null);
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
        { lap: Math.round(laps * 0.28), compound: "M" },
        { lap: Math.round(laps * 0.58), compound: "H" },
      ];
    }
    return [{ lap: Math.round(laps * 0.43), compound: "H" }];
  }, [circuit]);

  const leaderLap = cars.length
    ? Math.min(RACE_LAPS, Math.floor(Math.max(...cars.map((c) => c.dist))) + 1)
    : 0;

  function startRace() {
    const fresh = freshCars(userDriver, aiDriver, startCompound, circuit.laps);
    const aiCar = fresh.find((c) => c.isAI);
    aiCar.plan = aiPlan.map((p) => p.lap);
    aiCar.planCompounds = Object.fromEntries(aiPlan.map((p) => [p.lap, p.compound]));
    stateRef.current = { cars: fresh, clock: 0, sc: 0, scChecked: new Set(),
      userPlan: [...userPlan].sort((a, b) => a.lap - b.lap), userPlanDone: new Set() };
    setCars(fresh);
    setPaused(false);
    setClock(0);
    setSc(0);
    setLog([`Formation complete. You are on the pit wall for ${userDriver}. Cursira strategist controls ${aiDriver}.`]);
    setPhase("lights"); window.scrollTo({ top: 0 });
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
    if (!st || phase !== "racing" || paused) return;
    const me = st.cars.find((c) => c.isUser);
    if (me.pitTimer > 0 || me.finished) return;
    me.pendingCompound = compound;
    me.pitTimer = pitLaneTime(PIT_LOSS, sc > 0);
    addLog(`Lap ${Math.floor(me.dist) + 1}: YOU call BOX, ${compound === "S" ? "Soft" : compound === "M" ? "Medium" : "Hard"} tyres ready.`);
  }

  function setPace(mode) {
    const st = stateRef.current;
    if (!st || paused) return;
    const me = st.cars.find((c) => c.isUser);
    me.paceMode = mode;
    setCars([...st.cars]);
    addLog(`Lap ${Math.floor(me.dist) + 1}: YOU set pace ${PACE[mode].label}.`);
  }

  useEffect(() => {
    if (phase !== "racing" || paused) return;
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
        if (Math.random() < 0.012) {
          st.sc = 150 + Math.random() * 90;
          addLog(`Lap ${lapNow}: SAFETY CAR. Field bunches up. Pit loss is cheaper now.`);
        }
      }
      const underSC = st.sc > 0;

      const sorted = [...st.cars].sort((a, b) => b.dist - a.dist);
      const gapAhead = new Map();
      const gapBehind = new Map();
      sorted.forEach((c, i) => {
        gapAhead.set(c.code, i === 0 ? 99 : (sorted[i - 1].dist - c.dist) * BASE_LAP);
        gapBehind.set(c.code, i === sorted.length - 1 ? 99 : (c.dist - sorted[i + 1].dist) * BASE_LAP);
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
            car.pitTimer = pitLaneTime(PIT_LOSS, underSC);
            addLog(`Lap ${lap}: your planned stop executes. BOX, ${plannedStop.compound === "S" ? "Soft" : plannedStop.compound === "M" ? "Medium" : "Hard"}.`);
          }
        }
        // AI strategist and field strategy: pit on plan, or before the
        // wear cliff, and take cheap safety-car stops on worn tyres.
        if (!car.isUser && car.pitTimer <= 0 && car.lapCounted < lap) {
          const tyre = TYRE[car.compound];
          const wornOut = car.isAI
            ? car.wear >= tyre.cliff - 0.5
            : car.wear > tyre.cliff + 1;
          const planned = car.plan.includes(lap);
          if (underSC && car.wear > 12 && lap < RACE_LAPS - 10 && car.stops < 2) {
            car.pendingCompound = RACE_LAPS - lap > 18 ? "H" : "S";
            car.pitTimer = pitLaneTime(PIT_LOSS, true);
            car.lapCounted = lap;
            car.plan = car.plan.filter((x) => x > lap + 8);
            if (car.isAI) addLog(`Lap ${lap}: Cursira strategist takes the cheap stop under safety car. ${car.code} BOX.`);
          } else if (!underSC && (planned || wornOut) && lap < RACE_LAPS - 6) {
            const remaining = RACE_LAPS - lap;
            const next = (car.planCompounds && car.planCompounds[lap])
              || (remaining > 26 ? "M" : remaining > 16 ? "H" : "S");
            car.pendingCompound = next;
            car.pitTimer = pitLaneTime(PIT_LOSS, false);
            car.lapCounted = lap;
            if (car.isAI) addLog(`Lap ${lap}: Cursira strategist calls ${car.code} BOX for ${next === "S" ? "Soft" : next === "M" ? "Medium" : "Hard"}.`);
          }
        }
        // Pace management, same rules for rival and field: conserve
        // early and near the cliff, push only in DRS or defence range.
        if (!car.isUser) {
          const tyre = TYRE[car.compound];
          const close = gapAhead.get(car.code) < 1.2 || gapBehind.get(car.code) < 0.8;
          car.paceMode = close && car.wear < tyre.cliff - 6 ? "push"
            : lap <= 10 ? "conserve"
            : car.wear > tyre.cliff - 6 && lap < RACE_LAPS - 8 ? "conserve"
            : "balanced";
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
        const cliffExtra = car.wear > tyre.cliff
          ? tyre.cliffLoss * (car.wear - tyre.cliff) * 0.15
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
        if (Math.floor(car.dist) > prevLap && prevLap >= 0) {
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
          const target = lead - (sorted.indexOf(car)) * 0.012;
          if (car.dist < target) car.dist += Math.min(target - car.dist, dt / BASE_LAP * 0.08);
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
  }, [phase, speed, paused]);

  const classification = useMemo(
    () => [...cars].sort((a, b) => b.dist - a.dist),
    [cars]);
  const me = cars.find((c) => c.isUser);
  const rival = cars.find((c) => c.isAI);
  const myPos = me ? classification.indexOf(me) + 1 : null;
  const aiPos = rival ? classification.indexOf(rival) + 1 : null;
  const leaderDist = cars.length ? Math.max(...cars.map((c) => c.dist)) : 0;

  // Fastest lap banner: fires when the best completed lap time improves.
  useEffect(() => {
    if (phase !== "racing" || !cars.length) return;
    const timed = cars.filter((c) => c.lastLap && c.dist > 1.5);
    if (!timed.length) return;
    const best = timed.reduce((a, b) => (b.lastLap < a.lastLap ? b : a));
    if (!fastestRef.current || best.lastLap < fastestRef.current.time - 0.001) {
      const entry = { code: best.code, time: best.lastLap, lap: Math.floor(best.dist) };
      fastestRef.current = entry;
      setFastest(entry);
    }
  }, [cars, phase]);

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

  // Projected finish: project every car to race distance at current pace,
  // charging remaining planned stops at full pit loss.
  const projectedDist = (car, extraStops) => {
    const rem = Math.max(0, RACE_LAPS - car.dist);
    const lapTime = BASE_LAP + car.pace + TYRE[car.compound].offset
      + TYRE[car.compound].deg * circuit.degFactor * car.wear;
    const futureStops = extraStops !== undefined ? extraStops
      : car.isUser ? userPlan.filter((x) => x.lap > leaderLap).length
      : car.isAI ? aiPlan.filter((x) => x.lap > leaderLap).length
      : (car.plan || []).filter((x) => x > leaderLap).length;
    return car.dist + rem * (BASE_LAP / Math.max(1, lapTime))
      - futureStops * (PIT_LOSS / BASE_LAP);
  };
  const projPosOf = (focus, focusDist) => {
    if (!focus) return null;
    let pos = 1;
    for (const car of classification) {
      if (car.code === focus.code) continue;
      if (projectedDist(car) > focusDist) pos += 1;
    }
    return pos;
  };
  const myProjPos = me ? projPosOf(me, projectedDist(me)) : null;
  const aiProjPos = rival ? projPosOf(rival, projectedDist(rival)) : null;
  // Win probability vs rival: logistic on the gap, widening with laps left.
  const winProb = me && rival
    ? Math.round(100 / (1 + Math.exp(
        -((me.dist - rival.dist) * BASE_LAP) / (2 + lapsRemaining * 0.35))))
    : 50;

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
      // Fresh-tyre gain estimate vs staying on the current worn set.
      const freshGain = cand.plan.reduce((sum, stop) => {
        const lapsOnFresh = Math.max(0, RACE_LAPS - stop.lap);
        const gainPerLap = Math.max(0,
          (TYRE[me.compound].offset + TYRE[me.compound].deg * me.wear)
          - TYRE[stop.compound].offset);
        return sum + gainPerLap * Math.min(lapsOnFresh, 22) * 0.6;
      }, 0);
      const projDist = projectedDist(me, cand.plan.length) + freshGain / BASE_LAP;
      const projPos = projPosOf(me, projDist);
      const expPts = Math.max(0, (POINTS[projPos - 1] || 0)
        + Math.max(-1.5, Math.min(1.5, freshGain * 0.08)));
      return { ...cand, projPos, expPts };
    }).sort((a, b) => b.expPts - a.expPts);
  })();
  function queuePlan(plan) {
    setUserPlan(plan);
    const st = stateRef.current;
    if (st) {
      st.userPlan = [...plan].sort((a, b) => a.lap - b.lap);
      plan.forEach((x) => st.userPlanDone.delete(x.lap));
    }
    addLog(`Lap ${leaderLap}: YOU queue strategy ${plan.map((x) => `L${x.lap}${x.compound}`).join(" → ")}.`);
  }

  // Map labels for focus cars + leader, pushed apart when cars run close.
  const labelPos = (() => {
    const vb = circuit.viewBox.split(/\s+/).map(Number);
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
        x: pt.x + (ox / om) * 20, y: pt.y + (oy / om) * 20 });
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (Math.abs(a.x - b.x) < 40 && Math.abs(a.y - b.y) < 18) {
            b.y += b.y >= a.y ? 18 : -18;
            if (Math.abs(a.x - b.x) < 20) b.x += b.x >= a.x ? 22 : -22;
          }
        }
      }
    }
    const out = {};
    for (const it of items) {
      out[it.code] = {
        x: Math.min(vx + vw - 20, Math.max(vx + 20, it.x)),
        y: Math.min(vy + vh - 10, Math.max(vy + 10, it.y)),
      };
    }
    return out;
  })();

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
                Why: {circuit.degFactor > 1.1 || circuit.laps > 66
                  ? "high tyre degradation here, so Cursira splits the race into three stints and finishes on Hards before the cliff."
                  : "one stop is fastest here. Cursira conserves early, runs long on Hards, and only pushes in DRS range."}
              </p>
            </div>
          </div>
          <p className="note">
            Rival controlled by Cursira: <strong style={{ color: "#141413" }}>{aiDriver}</strong>.
            Two compounds must be used in the race, like real F1.
          </p>
          <button className="cta pg-start" onClick={startRace}>
            Start race
          </button>
        </div>
      )}

      {phase !== "setup" && (
        <div className="bc-shell">
          <div className="bc-strip">
            <span className="bc-circuit">{circuit.location}<small>{circuit.name}</small></span>
            <span className="bc-lap">LAP {Math.min(leaderLap, RACE_LAPS)}<small> / {RACE_LAPS}</small></span>
            {phase === "lights" ? (
              <span className="pg-lights" aria-label="Start lights">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className={i < lights ? "light on" : "light"} />
                ))}
              </span>
            ) : (
              <span className={sc > 0 ? "bc-flag sc" : "bc-flag green"}>
                {paused ? "PAUSED" : sc > 0 ? "SAFETY CAR" : "GREEN FLAG"}
              </span>
            )}
            <span className="bc-weather" title="Estimated conditions, not live telemetry">EST · AIR {airTemp.toFixed(1)}°C · TRK {trkTemp.toFixed(1)}°C · WIND {windKmh} km/h · HUM {humidity}%</span>
            {phase === "racing" && (
              <button aria-pressed={paused} onClick={() => setPaused(!paused)}>
                {paused ? "RESUME" : "PAUSE"}
              </button>
            )}
            <span className="pg-speed">
              {[2, 8, 20].map((v) => (
                <button key={v} aria-pressed={speed === v} onClick={() => setSpeed(v)}>
                  {v === 2 ? "1x" : v === 8 ? "4x" : "10x"}
                </button>
              ))}
            </span>
          </div>

          <div className="bc-main">
            <section className="bc-tower" aria-label="Timing tower">
              <div className="bc-tower-head">
                <span>TIMING · <span title="Sector colours are estimated from pace and tyre state">SEC EST</span></span>
                <button onClick={() => setGapMode(gapMode === "INT" ? "GAP" : "INT")}>
                  {gapMode}
                </button>
              </div>
              <div className="bc-rows">
                {classification.map((car, i) => {
                  const intGap = i === 0 ? null
                    : (classification[i - 1].dist - car.dist) * BASE_LAP;
                  const leadGap = (leaderDist - car.dist) * BASE_LAP;
                  return (
                    <div key={car.code}
                      className={`bc-row${car.isUser ? " you" : car.isAI ? " ai" : ""}`}>
                      <span className="bc-pos">{i + 1}</span>
                      <span className="bc-teamstripe" style={{ background: TEAM_COLORS[car.team] || "#848077" }} />
                      <span className="bc-code">{car.code}</span>
                      <span className="bc-sectors" aria-label="Sector estimate" title="Sector estimate">
                        {(sectorColors[car.code] || []).map((col, sec) => (
                          <i key={sec} style={{ background: col }} />
                        ))}
                      </span>
                      <span className="bc-gap">
                        {car.pitTimer > 0 ? "PIT"
                          : i === 0 ? "LEADER"
                          : `+${(gapMode === "INT" ? intGap : leadGap).toFixed(1)}`}
                      </span>
                      <span className={`bc-tyre comp-${car.compound}`}
                        style={{ color: TYRE_COLORS[car.compound], borderColor: TYRE_COLORS[car.compound] }}>
                        {car.compound}<small>{car.tyreAge}</small>
                      </span>
                      {car.pitTimer > 0
                        ? <span className="bc-pitpip" />
                        : intGap !== null && intGap < 1.0 && leaderLap > 2
                          ? <span className="bc-drs">DRS</span>
                          : <span />}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bc-mapwrap" aria-label="Live circuit">
              {sc > 0 && <div className="bc-banner rc">RACE CONTROL · SAFETY CAR DEPLOYED</div>}
              {fastest && phase === "racing" && sc <= 0 && (
                <div className="bc-banner fastest">
                  FASTEST LAP · {fastest.code} · {Math.floor(fastest.time / 60)}:{(fastest.time % 60).toFixed(3).padStart(6, "0")} · L{fastest.lap}
                </div>
              )}
              {battle && phase === "racing" && (
                <div className="bc-banner battle">
                  BATTLE · {battle.a.code} vs {battle.b.code} · {battle.gap.toFixed(1)}s
                </div>
              )}
              {((me && me.pitTimer > 0) || (rival && rival.pitTimer > 0)) && (
                <div className="bc-pittimer">
                  {me && me.pitTimer > 0 && <span className="you">{userDriver} PIT {me.pitTimer.toFixed(1)}s</span>}
                  {rival && rival.pitTimer > 0 && <span className="ai">{aiDriver} PIT {rival.pitTimer.toFixed(1)}s</span>}
                </div>
              )}
              <svg viewBox={circuit.viewBox} width="100%" role="img" aria-label="Live circuit map">
                <path d={circuitPath} fill="none" stroke="#DCD9CE" strokeWidth="17" strokeLinejoin="round" strokeDasharray="10 10" opacity="0.55" />
                <path d={circuitPath} fill="none" stroke="#C83E2B" strokeWidth="17" strokeLinejoin="round" strokeDasharray="10 10" strokeDashoffset="10" opacity="0.75" />
                <path d={circuitPath} fill="none" stroke="#B8B3A4" strokeWidth="13" strokeLinejoin="round" />
                <path d={circuitPath} fill="none" stroke="#ECEAE2" strokeWidth="11" strokeLinejoin="round" />
                <path ref={pathRef} d={circuitPath} fill="none" stroke="#848077" strokeWidth="1.6" strokeDasharray="7 6" />
                {(() => { const p = pointAt(0); const q = pointAt(0.004);
                  const dx = q.x - p.x, dy = q.y - p.y; const m = Math.hypot(dx, dy) || 1;
                  const nx = -dy / m, ny = dx / m;
                  return <line x1={p.x - nx * 9} y1={p.y - ny * 9} x2={p.x + nx * 9} y2={p.y + ny * 9}
                    stroke="#ffffff" strokeWidth="3" />; })()}
                {me && phase === "racing" && me.pitTimer <= 0 && (() => {
                  const g = pointAt(me.dist - PIT_LOSS / BASE_LAP);
                  return (
                    <g>
                      <circle cx={g.x} cy={g.y} r="9" fill="none" stroke="#1E5B3A"
                        strokeWidth="1.6" strokeDasharray="3 3" opacity="0.85" />
                      <text x={g.x} y={g.y - 14} fontSize="9" fontWeight="800"
                        textAnchor="middle" fill="#1E5B3A">REJOIN</text>
                    </g>
                  );
                })()}
                {classification.map((car) => {
                  const p = pointAt(car.dist);
                  const q = pointAt(car.dist + 0.004);
                  const angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
                  const isFocus = car.isUser || car.isAI;
                  const isLeader = classification[0] && car.code === classification[0].code;
                  const color = car.isUser ? "#1E5B3A" : car.isAI ? "#C83E2B" : "#525049";
                  const lp = labelPos[car.code] || { x: p.x, y: p.y - 20 };
                  const lx = lp.x;
                  const ly = lp.y;
                  return (
                    <g key={car.code}>
                      {(isFocus || isLeader) && (
                        <line x1={p.x} y1={p.y} x2={lx} y2={ly}
                          stroke={color} strokeWidth="0.8" opacity="0.5" />
                      )}
                      <g transform={`translate(${p.x},${p.y}) rotate(${angle})`}>
                        <rect x="-7" y="-3" width="14" height="6" rx="2.5"
                          fill={color} stroke="#FFFFFF" strokeWidth="1.2" />
                        <rect x="-2" y="-4.6" width="3.4" height="9.2" rx="1"
                          fill={color} stroke="#FFFFFF" strokeWidth="0.8" opacity="0.9" />
                      </g>
                      {(isFocus || isLeader) && (
                        <>
                          <rect x={lx - 18} y={ly - 8} width="36" height="15" rx="3"
                            fill="#FFFFFF" opacity="0.88" />
                          <text x={lx} y={ly + 3.5} fontSize="11.5"
                            fontWeight="800" textAnchor="middle" fill={color}>
                            {car.code}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="bc-maplegend">
                <span className="you">{userDriver} you</span>
                <span className="ai">{aiDriver} Cursira</span>
                <span>dashed ring: rejoin if you box now</span>
              </div>
            </section>

            <div className="bc-right">
              <section className="bc-panel bc-engineer" aria-label="Race engineer">
                <div className="bc-panel-head"><span>RACE ENGINEER</span><span>{userDriver}</span></div>
                <div className="bc-cells">
                  <div>
                    <small>GAPS</small>
                    <strong>{carAhead ? `${carAhead.code} +${gapAheadSec.toFixed(1)}` : "LEADING"}</strong>
                    <span>{carBehind ? `${carBehind.code} -${gapBehindSec.toFixed(1)}` : "no car behind"}</span>
                  </div>
                  <div>
                    <small>TYRE {me ? me.compound : ""} · EST</small>
                    <strong>{tyrePct}%</strong>
                    <span>cliff lap {cliffLap} est</span>
                  </div>
                  <div>
                    <small>FUEL / ERS · EST</small>
                    <strong>{fuelKg.toFixed(1)} kg</strong>
                    <span>ERS {ersPct}%</span>
                  </div>
                  <div>
                    <small>AIR</small>
                    <strong>{gapAheadSec !== null && gapAheadSec < 2 ? "DIRTY" : "CLEAN"}</strong>
                    <span>{gapAheadSec !== null && gapAheadSec < 1 ? "DRS range" : "no tow"}</span>
                  </div>
                </div>
                <div className="bc-radio">
                  {radio.map((r, i) => (
                    <div key={i} className={`bc-radio-line ${r.sev}`}>
                      <span>L{r.lap}</span><p>{r.text}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="bc-panel bc-strategist" aria-label="Strategist">
                <div className="bc-panel-head"><span>STRATEGIST</span><span>YOU vs CURSIRA</span></div>
                <table className="bc-vs">
                  <tbody>
                    <tr><th></th><th className="you">YOU {userDriver}</th><th className="ai">CURSIRA {aiDriver}</th></tr>
                    <tr><td>Position</td><td>P{myPos}</td><td>P{aiPos}</td></tr>
                    <tr><td>Proj. finish</td><td>{myProjPos ? `P${myProjPos}` : "—"}</td><td>{aiProjPos ? `P${aiProjPos}` : "—"}</td></tr>
                    <tr><td>Win prob.</td><td>{winProb}%</td><td>{100 - winProb}%</td></tr>
                    <tr><td>Tyre / age</td><td>{me ? `${me.compound} · ${me.tyreAge}L` : ""}</td><td>{rival ? `${rival.compound} · ${rival.tyreAge}L` : ""}</td></tr>
                    <tr><td>Pace</td><td>{me ? PACE[me.paceMode].label : ""}</td><td>{rival ? PACE[rival.paceMode].label : ""}</td></tr>
                    <tr><td>Stops</td><td>{me ? me.stops : ""}</td><td>{rival ? rival.stops : ""}</td></tr>
                    <tr><td>Plan</td>
                      <td>{startCompound}{[...userPlan].sort((a, b) => a.lap - b.lap).map((x) => ` L${x.lap}${x.compound}`).join(" →")}</td>
                      <td>M{aiPlan.map((x) => ` L${x.lap}${x.compound}`).join(" →")}</td></tr>
                    <tr><td>Next stop</td>
                      <td>{nextUserStop ? `Lap ${nextUserStop.lap} · ${nextUserStop.compound}` : "None"}</td>
                      <td>{nextAiStop ? `Lap ${nextAiStop.lap} · ${nextAiStop.compound}` : "None"}</td></tr>
                    <tr><td>Gap</td>
                      <td colSpan="2">{me && rival
                        ? `${Math.abs((me.dist - rival.dist) * BASE_LAP).toFixed(1)}s ${me.dist >= rival.dist ? "you ahead" : "Cursira ahead"}`
                        : ""}</td></tr>
                  </tbody>
                </table>
                <div className="bc-pitwindow" aria-label="Pit window">
                  <span className="bc-pw-label">PIT WINDOW</span>
                  <div className="bc-pw-track">
                    {userPlan.map((x, i) => (
                      <span key={`u${i}`} className="bc-pw-mark you"
                        style={{ left: `${(x.lap / RACE_LAPS) * 100}%` }} title={`You lap ${x.lap}`} />
                    ))}
                    {aiPlan.map((x, i) => (
                      <span key={`a${i}`} className="bc-pw-mark ai"
                        style={{ left: `${(x.lap / RACE_LAPS) * 100}%` }} title={`Cursira lap ${x.lap}`} />
                    ))}
                    <span className="bc-pw-cursor"
                      style={{ left: `${(leaderLap / RACE_LAPS) * 100}%` }} />
                  </div>
                  <span className="bc-pw-ends"><span>L1</span><span>L{RACE_LAPS}</span></span>
                </div>
                <p className="bc-undercut">
                  Box now and you rejoin {Math.abs(undercut).toFixed(1)}s{" "}
                  {undercut >= 0 ? "ahead of" : "behind"} {aiDriver} on fresh tyres.
                  {sc > 0 ? " Safety car makes this stop cheaper." : ""}
                </p>
                {altPlans.length > 0 && (
                  <div className="bc-alts">
                    <span className="bc-pw-label">ALTERNATIVE PLANS · EXPECTED POINTS</span>
                    {altPlans.map((alt, i) => (
                      <div key={alt.name} className="bc-alt">
                        <span className="bc-alt-rank">#{i + 1}</span>
                        <span className="bc-alt-name">{alt.name}</span>
                        <span className="bc-alt-pts">{alt.expPts.toFixed(1)} E[PTS] · P{alt.projPos}</span>
                        <button onClick={() => queuePlan(alt.plan)}>QUEUE</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          <div className="bc-dock">
            <span className="bc-dock-status">
              <strong>{userDriver} P{myPos}</strong>
              <span>{me ? `${me.compound} · ${me.tyreAge}L · ${me.stops} stop${me.stops === 1 ? "" : "s"}` : ""}</span>
              {me && me.pitTimer > 0 && <span className="bc-inpit">IN PIT LANE</span>}
            </span>
            {phase === "racing" && (
              <button aria-pressed={paused} onClick={() => setPaused(!paused)}>
                {paused ? "RESUME" : "PAUSE"}
              </button>
            )}
            <span className="bc-dock-group" aria-label="Pace mode">
              {["conserve", "balanced", "push"].map((mode) => (
                <button key={mode} aria-pressed={me && me.paceMode === mode}
                  disabled={phase !== "racing" || paused} onClick={() => setPace(mode)}>
                  {PACE[mode].label}
                </button>
              ))}
            </span>
            <span className="bc-dock-group" aria-label="Pit stop">
              {["S", "M", "H"].map((c) => (
                <button key={c} className="pg-box"
                  disabled={phase !== "racing" || paused || (me && me.pitTimer > 0)}
                  onClick={() => pitNow(c)}>
                  BOX {c === "S" ? "Soft" : c === "M" ? "Medium" : "Hard"}
                </button>
              ))}
            </span>
            <span className={legal ? "bc-legal ok" : "bc-legal warn"}>
              {legal ? "2 COMPOUNDS USED · LEGAL" : "1 COMPOUND · MUST STOP"}
            </span>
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
        </div>
      )}
    </div>
  );
}
