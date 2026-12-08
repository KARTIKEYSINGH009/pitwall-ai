import { Strategy, type CircuitSpec, type SimContext } from './models';
import { deterministicTotalTime, strategyLapTimes } from './tyreModel';

export const STATIONARY_STOP = 2.4;
export const TRAFFIC_COST_SCALE = 10.0;
export const SC_LAP_COST = 22.0;
export const VSC_LAP_COST = 10.0;
export const SC_PIT_LOSS_FACTOR = 0.45;
export const VSC_PIT_LOSS_FACTOR = 0.65;

export const DEFAULT_FIELD_OFFSETS: readonly number[] = [
  -0.55, -0.35, -0.2, -0.05, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85,
  1.0, 1.15, 1.3, 1.45, 1.6, 1.8, 2.0, 2.25, 2.5,
];

class SeededRng {
  private state: number;
  private spareNormal: number | null = null;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 1;
  }

  next(): number {
    // Mulberry32 fast deterministic 32-bit PRNG
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  randInt(minInclusive: number, maxExclusive: number): number {
    const span = Math.max(1, maxExclusive - minInclusive);
    return minInclusive + Math.floor(this.next() * span);
  }

  normal(mean = 0.0, std = 1.0): number {
    if (this.spareNormal !== null) {
      const z = this.spareNormal;
      this.spareNormal = null;
      return mean + std * z;
    }
    let u = 0.0;
    let v = 0.0;
    while (u <= 1e-12) u = this.next();
    v = this.next();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    this.spareNormal = z1;
    return mean + std * z0;
  }
}

export function defaultRivalStrategy(circuit: CircuitSpec): Strategy {
  const first = Math.max(10, Math.floor(circuit.laps * 0.45));
  return new Strategy([
    { compound: 'M', laps: first },
    { compound: 'H', laps: circuit.laps - first },
  ]);
}

function crowding(stopLap: number, circuit: CircuitSpec): number {
  const frac = stopLap / circuit.laps;
  return Math.exp(-Math.pow(frac - 0.45, 2) / (2 * 0.18 * 0.18));
}

export function trafficRisk(strategy: Strategy, circuit: CircuitSpec): number {
  let risk = 0.0;
  for (const lap of strategy.stopLaps) {
    risk = Math.max(risk, crowding(lap, circuit) * circuit.overtakeDifficulty);
  }
  return Math.round(risk * 1000) / 1000;
}

export function expectedTrafficCost(strategy: Strategy, circuit: CircuitSpec): number {
  let total = 0.0;
  for (const lap of strategy.stopLaps) {
    total += crowding(lap, circuit) * circuit.overtakeDifficulty * TRAFFIC_COST_SCALE;
  }
  return total;
}

export function makeContext(
  circuit: CircuitSpec,
  nSims: number,
  seed = 42,
  _focalPaceOffset = 0.0,
  lapSigma = 0.28,
  fieldOffsets: readonly number[] = DEFAULT_FIELD_OFFSETS,
): SimContext {
  const rng = new SeededRng(seed);
  const nRivals = fieldOffsets.length;

  const drawEvents = (prob: number, minDur: number, maxDur: number) => {
    const starts = new Int32Array(nSims);
    const durations = new Int32Array(nSims);
    const maxStartExclusive = Math.max(6, circuit.laps - 8);
    for (let i = 0; i < nSims; i++) {
      if (rng.next() < prob) {
        starts[i] = rng.randInt(5, maxStartExclusive);
        durations[i] = rng.randInt(minDur, maxDur + 1);
      } else {
        starts[i] = -1;
        durations[i] = 0;
      }
    }
    return { starts, durations };
  };

  const sc = drawEvents(circuit.scProb, 3, 6);
  const vsc = drawEvents(circuit.vscProb, 2, 3);

  const rivalStrategy = defaultRivalStrategy(circuit);
  const rivalStopLap = rivalStrategy.stopLaps[0];
  const rivalTraffic = expectedTrafficCost(rivalStrategy, circuit);
  const rivalBase = fieldOffsets.map(
    (o) => deterministicTotalTime(rivalStrategy, circuit, o) + rivalTraffic,
  );

  const raceSigma = 4.5;
  const rivalTotals = new Float64Array(nSims * nRivals);

  for (let i = 0; i < nSims; i++) {
    const scDur = sc.durations[i];
    const vscDur = vsc.durations[i];
    const scStart = sc.starts[i];
    const vscStart = vsc.starts[i];

    const scLapAdd = scDur * SC_LAP_COST + vscDur * VSC_LAP_COST;
    const rivalUnderSc =
      scStart >= 0 && rivalStopLap >= scStart && rivalStopLap < scStart + scDur;
    const rivalUnderVsc =
      vscStart >= 0 && rivalStopLap >= vscStart && rivalStopLap < vscStart + vscDur;

    let pitDiscount = 0.0;
    if (rivalUnderSc) pitDiscount += circuit.pitLoss * (1 - SC_PIT_LOSS_FACTOR);
    if (rivalUnderVsc) pitDiscount += circuit.pitLoss * (1 - VSC_PIT_LOSS_FACTOR);

    const rowOffset = i * nRivals;
    for (let j = 0; j < nRivals; j++) {
      rivalTotals[rowOffset + j] =
        rivalBase[j] + rng.normal(0.0, raceSigma) + scLapAdd - pitDiscount;
    }
  }

  const lapNoise = new Float64Array(nSims * circuit.laps);
  for (let idx = 0; idx < lapNoise.length; idx++) {
    lapNoise[idx] = rng.normal(0.0, lapSigma);
  }

  const degJitter = new Float64Array(nSims);
  for (let i = 0; i < nSims; i++) {
    degJitter[i] = rng.normal(1.0, 0.15);
  }

  const pitNoise = new Float64Array(nSims * 3);
  for (let idx = 0; idx < pitNoise.length; idx++) {
    pitNoise[idx] = Math.abs(rng.normal(0.0, 0.35));
  }

  return {
    nSims,
    scStart: sc.starts,
    scDuration: sc.durations,
    vscStart: vsc.starts,
    vscDuration: vsc.durations,
    rivalTotals,
    nRivals,
    lapNoise,
    degJitter,
    pitNoise,
  };
}

export function simulateStrategy(
  strategy: Strategy,
  circuit: CircuitSpec,
  paceOffset: number,
  ctx: SimContext,
): { totals: Float64Array; positions: Int32Array } {
  const { nSims, nRivals } = ctx;
  const laps = circuit.laps;
  const baseTimes = strategyLapTimes(strategy, circuit, paceOffset);
  const baseLap0 = baseTimes[0];

  let deviationSum = 0.0;
  for (let l = 0; l < laps; l++) {
    deviationSum += baseTimes[l] - baseLap0;
  }

  const trafficCost = expectedTrafficCost(strategy, circuit);
  const stopLaps = strategy.stopLaps;
  const totals = new Float64Array(nSims);
  const positions = new Int32Array(nSims);

  for (let i = 0; i < nSims; i++) {
    const scStart = ctx.scStart[i];
    const scEnd = scStart + ctx.scDuration[i];
    const vscStart = ctx.vscStart[i];
    const vscEnd = vscStart + ctx.vscDuration[i];

    let total = baseLap0 * laps + ctx.degJitter[i] * deviationSum + trafficCost;

    const lapRow = i * laps;
    for (let l = 0; l < laps; l++) {
      total += ctx.lapNoise[lapRow + l];
    }

    // Add SC / VSC lap costs for laps within [0, laps)
    if (scStart >= 0) {
      const clampedStart = Math.max(0, scStart);
      const clampedEnd = Math.min(laps, scEnd);
      if (clampedEnd > clampedStart) {
        total += (clampedEnd - clampedStart) * SC_LAP_COST;
      }
    }
    if (vscStart >= 0) {
      const clampedStart = Math.max(0, vscStart);
      const clampedEnd = Math.min(laps, vscEnd);
      if (clampedEnd > clampedStart) {
        total += (clampedEnd - clampedStart) * VSC_LAP_COST;
      }
    }

    const pitRow = i * 3;
    for (let k = 0; k < stopLaps.length; k++) {
      const stopLap = stopLaps[k];
      const underSc =
        stopLap < laps && scStart >= 0 && stopLap >= scStart && stopLap < scEnd;
      const underVsc =
        stopLap < laps && vscStart >= 0 && stopLap >= vscStart && stopLap < vscEnd;

      let loss = circuit.pitLoss + STATIONARY_STOP;
      if (underSc) {
        loss = circuit.pitLoss * SC_PIT_LOSS_FACTOR + STATIONARY_STOP;
      } else if (underVsc) {
        loss = circuit.pitLoss * VSC_PIT_LOSS_FACTOR + STATIONARY_STOP;
      }
      total += loss + ctx.pitNoise[pitRow + k];
    }

    totals[i] = total;

    let fasterRivals = 0;
    const rivalRow = i * nRivals;
    for (let j = 0; j < nRivals; j++) {
      if (ctx.rivalTotals[rivalRow + j] < total) {
        fasterRivals++;
      }
    }
    positions[i] = 1 + fasterRivals;
  }

  return { totals, positions };
}
