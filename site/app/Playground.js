"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CIRCUITS } from "./circuits";
import SpaceTimeStrategyLoom, {
  GRID, TYRE, PACE, pitLaneTime, buildRibbon, freshCars,
} from "./SpaceTimeStrategyLoom";

// Cursira Playground: you are the race strategist. This component owns
// the simulation engine and the setup screen; the race view is
// SpaceTimeStrategyLoom, fed exactly the props below. Simplified
// simulation using PitWall style parameters: compound offsets and
// degradation, fuel burn, dirty air, overtake difficulty, pit loss
// and safety cars.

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
  const [speed, setSpeed] = useState(10); // sim seconds per real second
  const [paused, setPaused] = useState(false);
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

  function handlePaceChange(mode) {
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
          setScLaps((l) => [...l, lapNow]);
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
  const ribbon = useMemo(() => buildRibbon(circuit.path), [circuit]);
  const pointAt = (frac) => ribbon ? ribbon.pointAt(frac) : { x: 320, y: 210 };

  // The Loom queues plans through setUserPlan (onQueuePlan) and arms
  // BOX through onBoxCall; both land here so the engine copy of the
  // plan, its executed-stop set and the engineer log stay in sync.
  const syncedPlanRef = useRef("");
  useEffect(() => {
    const st = stateRef.current;
    if (!st || phase === "setup") return;
    const sorted = [...userPlan].sort((a, b) => a.lap - b.lap);
    const key = JSON.stringify(sorted);
    if (key === JSON.stringify(st.userPlan)) { syncedPlanRef.current = key; return; }
    st.userPlan = sorted;
    sorted.forEach((x) => { if (x.lap > leaderLap) st.userPlanDone.delete(x.lap); });
    if (phase === "racing" && syncedPlanRef.current !== key) {
      addLog(`Lap ${leaderLap}: YOU queue strategy ${sorted.map((x) => `L${x.lap}${x.compound}`).join(" \u2192 ")}.`);
    }
    syncedPlanRef.current = key;
  }, [userPlan, phase]);
  function handleBoxCall(plan) { setUserPlan(plan); }
  function handleBackToSetup() { setPhase("setup"); }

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
        <SpaceTimeStrategyLoom
          classification={classification}
          leaderLap={leaderLap}
          sc={sc}
          log={log}
          userPlan={userPlan}
          aiPlan={aiPlan}
          circuit={circuit}
          pointAt={pointAt}
          speed={speed}
          paused={paused}
          onSetSpeed={setSpeed}
          onTogglePause={() => setPaused((p) => !p)}
          onSetPace={handlePaceChange}
          onBoxCall={handleBoxCall}
          onQueuePlan={setUserPlan}
          onReset={handleBackToSetup}
        />
      )}
    </div>
  );
}
