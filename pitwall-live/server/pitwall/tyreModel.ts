import { COMPOUNDS, type CircuitSpec, type Strategy } from './models';
import type { DryCompound } from '../../src/types/pitwall';

export const FUEL_EFFECT_PER_LAP = 0.055;

export function stintLapTimes(
  compound: DryCompound,
  length: number,
  baseLap: number,
  paceOffset: number,
  lapsRemainingAtStintStart: number,
  degFactor = 1.0,
): Float64Array {
  const spec = COMPOUNDS[compound];
  const out = new Float64Array(length);
  for (let age = 0; age < length; age++) {
    const cliffLaps = Math.max(0.0, age - spec.cliffAge + 1);
    const deg = degFactor * (spec.degRate * age + spec.cliffRate * cliffLaps);
    const warmup = age === 0 ? spec.warmup : 0.0;
    const lapsRemaining = lapsRemainingAtStintStart - age;
    const fuel = FUEL_EFFECT_PER_LAP * Math.max(lapsRemaining - 1, 0);
    out[age] = baseLap + paceOffset + spec.offset + deg + warmup + fuel;
  }
  return out;
}

export function strategyLapTimes(
  strategy: Strategy,
  circuit: CircuitSpec,
  paceOffset: number,
): Float64Array {
  const out = new Float64Array(circuit.laps);
  let remaining = circuit.laps;
  let offset = 0;
  for (const stint of strategy.stints) {
    const chunk = stintLapTimes(
      stint.compound,
      stint.laps,
      circuit.baseLap,
      paceOffset,
      remaining,
      circuit.degFactor,
    );
    out.set(chunk, offset);
    offset += stint.laps;
    remaining -= stint.laps;
  }
  return out;
}

export function deterministicTotalTime(
  strategy: Strategy,
  circuit: CircuitSpec,
  paceOffset: number,
  stationaryStop = 2.4,
): number {
  const laps = strategyLapTimes(strategy, circuit, paceOffset);
  let green = 0.0;
  for (let i = 0; i < laps.length; i++) {
    green += laps[i];
  }
  return green + strategy.stops * (circuit.pitLoss + stationaryStop);
}
