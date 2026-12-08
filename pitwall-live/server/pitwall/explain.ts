import {
  COMPOUNDS,
  Strategy,
  type CircuitSpec,
  type StrategyResultInternal,
} from './models';
import { expectedTrafficCost } from './simulator';
import { deterministicTotalTime } from './tyreModel';
import type { DryCompound, PitWindowSummary } from '../../src/types/pitwall';

export function firstStopWindow(
  best: Strategy,
  circuit: CircuitSpec,
  paceOffset: number,
  tolerance = 1.0,
): PitWindowSummary | null {
  if (best.stops < 1) return null;
  const compounds = best.stints.map((s) => s.compound);
  const origFirst = best.stints[0].laps;
  const restTotal = circuit.laps - origFirst;
  const restProps = best.stints.slice(1).map((s) => s.laps / restTotal);

  const times = new Map<number, number>();
  const start = Math.max(4, origFirst - 10);
  const end = Math.min(circuit.laps - 8, origFirst + 10);

  for (let first = start; first <= end; first++) {
    const remaining = circuit.laps - first;
    const lengths: number[] = [];
    let acc = 0;
    for (let i = 0; i < restProps.length; i++) {
      if (i === restProps.length - 1) {
        lengths.push(remaining - acc);
      } else {
        const len = Math.max(3, Math.round(restProps[i] * remaining));
        lengths.push(len);
        acc += len;
      }
    }
    const stints = compounds.map((compound, idx) => ({
      compound,
      laps: idx === 0 ? first : lengths[idx - 1],
    }));
    const s = new Strategy(stints);
    if (s.isLegal(circuit.laps)) {
      times.set(
        first,
        deterministicTotalTime(s, circuit, paceOffset) +
          expectedTrafficCost(s, circuit),
      );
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
    fromCompound: best.stints[0].compound,
    toCompound: best.stints[1].compound,
  };
}

export function undercutPaybackLaps(
  circuit: CircuitSpec,
  oldCompound: DryCompound,
  newCompound: DryCompound,
): number | null {
  const o = COMPOUNDS[oldCompound];
  const n = COMPOUNDS[newCompound];
  const oldPace = o.offset + circuit.degFactor * o.degRate * 10;
  const newPace = n.offset;
  const advantage = oldPace - newPace;
  if (advantage <= 0) return null;
  return (circuit.pitLoss + 2.4) / advantage;
}

export function explain(
  best: StrategyResultInternal,
  runnerUp: StrategyResultInternal | null,
  circuit: CircuitSpec,
  paceOffset: number,
  nSims: number,
): string {
  const s = best.strategy;
  const lines: string[] = [];

  lines.push(
    `Recommended: ${s.label()} at ${circuit.name} (${s.stops} stop${s.stops === 1 ? '' : 's'}, ${nSims.toLocaleString('en-US')} simulated races).`,
  );
  lines.push(
    `Expected finish P${best.meanPosition.toFixed(1)} on average, win ${Math.round(best.winProb * 100)}%, podium ${Math.round(best.podiumProb * 100)}%, points ${Math.round(best.pointsProb * 100)}%. Mean race time ${best.meanTime.toFixed(1)}s, bad-day (90th percentile) ${best.p90Time.toFixed(1)}s.`,
  );

  if (s.stops >= 1) {
    const window = firstStopWindow(s, circuit, paceOffset);
    if (window) {
      lines.push(
        `Pit window for first stop (${window.fromCompound} to ${window.toCompound}): laps ${window.windowStart} to ${window.windowEnd} are within 1.0s of best lap (${window.bestLap}).`,
      );
    }
    const payback = undercutPaybackLaps(
      circuit,
      s.stints[0].compound,
      s.stints[1].compound,
    );
    if (payback === null || payback > 40) {
      const text =
        payback === null
          ? 'never fully repays on pace alone'
          : `needs roughly ${Math.round(payback)} laps`;
      lines.push(
        `Undercut maths: fresh ${s.stints[1].compound} does not repay the ${(circuit.pitLoss + 2.4).toFixed(1)}s stop cost quickly (${text}), so track position and the overcut dominate.`,
      );
    } else {
      lines.push(
        `Undercut maths: fresh ${s.stints[1].compound} repays the ${(circuit.pitLoss + 2.4).toFixed(1)}s stop cost in about ${Math.round(payback)} laps; cover rivals stopping inside this range.`,
      );
    }
  }

  if (best.trafficRisk >= 0.6) {
    lines.push(
      `Traffic risk is high (${best.trafficRisk.toFixed(2)}): track position is critical around the midfield pit window.`,
    );
  } else if (best.trafficRisk <= 0.3) {
    lines.push(
      `Traffic risk is low (${best.trafficRisk.toFixed(2)}): overtaking is workable, so raw pace drives the call.`,
    );
  }

  if (runnerUp) {
    const delta = runnerUp.meanTime - best.meanTime;
    const sign = delta >= 0 ? '+' : '';
    lines.push(
      `Next best is ${runnerUp.strategy.label()}: expected P${runnerUp.meanPosition.toFixed(1)}, ${sign}${delta.toFixed(1)}s mean time vs recommendation.`,
    );
  }

  lines.push(
    `Safety car probability modelled at ${Math.round(circuit.scProb * 100)}%, including cheap stops under yellows.`,
  );

  return lines.join(' ');
}
