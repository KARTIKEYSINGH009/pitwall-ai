import {
  Strategy,
  type CircuitSpec,
  type StrategyResultInternal,
} from './models';
import {
  expectedTrafficCost,
  makeContext,
  simulateStrategy,
  trafficRisk,
} from './simulator';
import { deterministicTotalTime } from './tyreModel';
import type { DryCompound } from '../../src/types/pitwall';

export const COMPOUND_ORDERS_1_STOP: readonly [DryCompound, DryCompound][] = [
  ['S', 'M'],
  ['S', 'H'],
  ['M', 'S'],
  ['M', 'H'],
  ['H', 'S'],
  ['H', 'M'],
];

export const COMPOUND_ORDERS_2_STOP: readonly [DryCompound, DryCompound, DryCompound][] = [
  ['S', 'M', 'H'],
  ['S', 'M', 'M'],
  ['M', 'S', 'M'],
  ['M', 'S', 'H'],
  ['M', 'H', 'S'],
  ['S', 'H', 'M'],
  ['M', 'M', 'H'],
  ['H', 'M', 'S'],
];

export function generateCandidates(
  circuit: CircuitSpec,
  startCompound: DryCompound | null = null,
): Strategy[] {
  const laps = circuit.laps;
  const out: Strategy[] = [];

  const ok = (first: DryCompound): boolean =>
    startCompound === null || first === startCompound;

  const legal = (s: Strategy): boolean => {
    if (!s.isLegal(laps)) return false;
    if (
      circuit.maxStintLaps !== null &&
      s.stints.some((stint) => stint.laps > circuit.maxStintLaps!)
    ) {
      return false;
    }
    return true;
  };

  for (const [c1, c2] of COMPOUND_ORDERS_1_STOP) {
    if (!ok(c1)) continue;
    for (let stop = 10; stop < laps - 8; stop += 2) {
      const s = new Strategy([
        { compound: c1, laps: stop },
        { compound: c2, laps: laps - stop },
      ]);
      if (legal(s)) out.push(s);
    }
  }

  for (const [c1, c2, c3] of COMPOUND_ORDERS_2_STOP) {
    if (!ok(c1)) continue;
    for (let s1 = 8; s1 < laps - 20; s1 += 4) {
      for (let s2 = s1 + 8; s2 < laps - 7; s2 += 4) {
        const s = new Strategy([
          { compound: c1, laps: s1 },
          { compound: c2, laps: s2 - s1 },
          { compound: c3, laps: laps - s2 },
        ]);
        if (legal(s)) out.push(s);
      }
    }
  }

  return out;
}

function percentile(values: Float64Array, p: number): number {
  const sorted = Float64Array.from(values).sort();
  if (sorted.length === 0) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function recommend(
  circuit: CircuitSpec,
  paceOffset = 0.0,
  startCompound: DryCompound | null = null,
  nSims = 2000,
  seed = 42,
  shortlistSize = 6,
): StrategyResultInternal[] {
  const candidates = generateCandidates(circuit, startCompound);
  const scored: StrategyResultInternal[] = candidates.map((strategy) => ({
    strategy,
    deterministicTime:
      deterministicTotalTime(strategy, circuit, paceOffset) +
      expectedTrafficCost(strategy, circuit),
    meanTime: 0,
    p90Time: 0,
    meanPosition: 0,
    winProb: 0,
    podiumProb: 0,
    pointsProb: 0,
    trafficRisk: 0,
  }));

  scored.sort((a, b) => a.deterministicTime - b.deterministicTime);

  const finalists: StrategyResultInternal[] = scored.slice(
    0,
    Math.max(2, shortlistSize - 2),
  );

  for (const stops of [1, 2]) {
    if (!finalists.some((r) => r.strategy.stops === stops)) {
      const bestOfFamily = scored.find((r) => r.strategy.stops === stops);
      if (bestOfFamily) finalists.push(bestOfFamily);
    }
  }

  for (const r of scored) {
    if (finalists.length >= shortlistSize) break;
    if (!finalists.includes(r)) finalists.push(r);
  }

  const ctx = makeContext(circuit, nSims, seed, paceOffset);

  for (const r of finalists) {
    const { totals, positions } = simulateStrategy(r.strategy, circuit, paceOffset, ctx);
    let timeSum = 0;
    let posSum = 0;
    let wins = 0;
    let podiums = 0;
    let points = 0;

    for (let i = 0; i < nSims; i++) {
      timeSum += totals[i];
      const pos = positions[i];
      posSum += pos;
      if (pos === 1) wins++;
      if (pos <= 3) podiums++;
      if (pos <= 10) points++;
    }

    r.meanTime = timeSum / nSims;
    r.p90Time = percentile(totals, 90);
    r.meanPosition = posSum / nSims;
    r.winProb = wins / nSims;
    r.podiumProb = podiums / nSims;
    r.pointsProb = points / nSims;
    r.trafficRisk = trafficRisk(r.strategy, circuit);
  }

  finalists.sort((a, b) => {
    if (a.meanPosition !== b.meanPosition) return a.meanPosition - b.meanPosition;
    return a.meanTime - b.meanTime;
  });

  return finalists;
}

export function pitWindow(
  circuit: CircuitSpec,
  paceOffset: number,
  compoundPair: [DryCompound, DryCompound],
  tolerance = 1.0,
): { bestLap: number; windowStart: number; windowEnd: number } | null {
  const laps = circuit.laps;
  const times = new Map<number, number>();
  for (let stop = 8; stop < laps - 6; stop++) {
    const s = new Strategy([
      { compound: compoundPair[0], laps: stop },
      { compound: compoundPair[1], laps: laps - stop },
    ]);
    if (s.isLegal(laps)) {
      times.set(stop, deterministicTotalTime(s, circuit, paceOffset));
    }
  }
  if (times.size === 0) return null;

  let bestLap = 0;
  let bestTime = Infinity;
  for (const [lap, t] of times.entries()) {
    if (t < bestTime) {
      bestTime = t;
      bestLap = lap;
    }
  }

  const good: number[] = [];
  for (const [lap, t] of times.entries()) {
    if (t <= bestTime + tolerance) good.push(lap);
  }

  return {
    bestLap,
    windowStart: Math.min(...good),
    windowEnd: Math.max(...good),
  };
}
