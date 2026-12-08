import type { DryCompound, StrategyStint } from '../../src/types/pitwall';

export interface CompoundSpec {
  readonly name: DryCompound;
  readonly offset: number;
  readonly degRate: number;
  readonly cliffAge: number;
  readonly cliffRate: number;
  readonly warmup: number;
}

export const COMPOUNDS: Record<DryCompound, CompoundSpec> = {
  S: { name: 'S', offset: -0.55, degRate: 0.085, cliffAge: 14, cliffRate: 0.1, warmup: 0.4 },
  M: { name: 'M', offset: 0.0, degRate: 0.055, cliffAge: 22, cliffRate: 0.07, warmup: 0.4 },
  H: { name: 'H', offset: 0.45, degRate: 0.035, cliffAge: 32, cliffRate: 0.05, warmup: 0.4 },
};

export interface CircuitSpec {
  readonly key: string;
  readonly name: string;
  readonly laps: number;
  readonly baseLap: number;
  readonly pitLoss: number;
  readonly scProb: number;
  readonly vscProb: number;
  readonly overtakeDifficulty: number;
  readonly degFactor: number;
  readonly maxStintLaps: number | null;
}

export class Strategy {
  readonly stints: readonly StrategyStint[];

  constructor(stints: StrategyStint[]) {
    this.stints = stints;
  }

  get stops(): number {
    return this.stints.length - 1;
  }

  get compoundsUsed(): Set<DryCompound> {
    return new Set(this.stints.map((s) => s.compound));
  }

  get stopLaps(): number[] {
    const laps: number[] = [];
    let acc = 0;
    for (let i = 0; i < this.stints.length - 1; i++) {
      acc += this.stints[i].laps;
      laps.push(acc);
    }
    return laps;
  }

  label(): string {
    const parts = this.stints.map((s) => s.compound).join('-');
    const stops = this.stopLaps.join(',');
    return `${parts} (pit laps: ${stops})`;
  }

  isLegal(totalLaps: number): boolean {
    const sum = this.stints.reduce((acc, s) => acc + s.laps, 0);
    return (
      sum === totalLaps &&
      this.compoundsUsed.size >= 2 &&
      this.stints.every((s) => s.laps >= 3)
    );
  }
}

export interface SimContext {
  readonly nSims: number;
  readonly scStart: Int32Array;
  readonly scDuration: Int32Array;
  readonly vscStart: Int32Array;
  readonly vscDuration: Int32Array;
  readonly rivalTotals: Float64Array; // flat (nSims * nRivals)
  readonly nRivals: number;
  readonly lapNoise: Float64Array; // flat (nSims * laps)
  readonly degJitter: Float64Array; // (nSims)
  readonly pitNoise: Float64Array; // flat (nSims * 3)
}

export interface StrategyResultInternal {
  strategy: Strategy;
  deterministicTime: number;
  meanTime: number;
  p90Time: number;
  meanPosition: number;
  winProb: number;
  podiumProb: number;
  pointsProb: number;
  trafficRisk: number;
}
