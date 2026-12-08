import type {
  DriverTiming,
  DryCompound,
  RaceState,
  StrategyApiResponse,
  TyreCompound,
} from '../types/pitwall';

export interface TyreVisual {
  short: string;
  label: string;
  swatchClass: string;
  textClass: string;
  barHex: string;
}

export function getTyreVisual(compound: TyreCompound | DryCompound): TyreVisual {
  switch (compound) {
    case 'SOFT':
    case 'S':
      return {
        short: 'S',
        label: 'SOFT',
        swatchClass: 'bg-[#DC2626] text-white',
        textClass: 'text-[#F87171]',
        barHex: '#DC2626',
      };
    case 'MEDIUM':
    case 'M':
      return {
        short: 'M',
        label: 'MED',
        swatchClass: 'bg-[#D97706] text-[#0B0D10]',
        textClass: 'text-[#FBBF24]',
        barHex: '#D97706',
      };
    case 'HARD':
    case 'H':
      return {
        short: 'H',
        label: 'HARD',
        swatchClass: 'bg-[#D1D5DB] text-[#0B0D10]',
        textClass: 'text-[#E5E7EB]',
        barHex: '#D1D5DB',
      };
    case 'INTERMEDIATE':
      return {
        short: 'I',
        label: 'INT',
        swatchClass: 'bg-[#16A34A] text-white',
        textClass: 'text-[#4ADE80]',
        barHex: '#16A34A',
      };
    case 'WET':
      return {
        short: 'W',
        label: 'WET',
        swatchClass: 'bg-[#2563EB] text-white',
        textClass: 'text-[#60A5FA]',
        barHex: '#2563EB',
      };
    default:
      return {
        short: '?',
        label: 'UNK',
        swatchClass: 'bg-[#2A3140] text-[#8B95A5]',
        textClass: 'text-[#8B95A5]',
        barHex: '#4B5563',
      };
  }
}

export function formatLapTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return '—';
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds - mins * 60;
  const remStr = rem.toFixed(3).padStart(6, '0');
  return mins > 0 ? `${mins}:${remStr}` : `${rem.toFixed(3)}s`;
}

export function formatUtcClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(11, 19) + ' UTC';
}

export function toDryCompound(compound: TyreCompound): DryCompound | null {
  if (compound === 'SOFT') return 'S';
  if (compound === 'MEDIUM') return 'M';
  if (compound === 'HARD') return 'H';
  return null;
}

export function buildClientContextSummary(
  raceState: RaceState | null,
  strategy: StrategyApiResponse | null,
  focalDriver: DriverTiming | null,
): string {
  const lines: string[] = [];

  if (raceState) {
    lines.push(
      `STATUS: ${raceState.isLive ? 'LIVE RACE' : 'COMPLETED RACE (NOT LIVE)'}`,
    );
    lines.push(raceState.statusMessage);
    lines.push(
      `SESSION: ${raceState.session.year} ${raceState.session.countryName} ${raceState.session.sessionName} (${raceState.session.circuitShortName})`,
    );
    lines.push(
      `LAP: ${raceState.lap.current ?? '?'} / ${raceState.lap.total ?? '?'}`,
    );
    if (focalDriver) {
      lines.push(
        `FOCAL CAR: P${focalDriver.position} #${focalDriver.driverNumber} ${focalDriver.acronym} (${focalDriver.teamName}), gap ${focalDriver.gapToLeader}, interval ${focalDriver.interval}, tyre ${focalDriver.compound} age ${focalDriver.stintAge ?? '?'}, stops ${focalDriver.pitStops}`,
      );
    }
    lines.push('TOP 10:');
    for (const d of raceState.drivers.slice(0, 10)) {
      lines.push(
        `P${d.position} ${d.acronym} gap ${d.gapToLeader} int ${d.interval} tyre ${d.compound}(${d.stintAge ?? '?'}) stops ${d.pitStops}`,
      );
    }
    if (raceState.raceControl.length > 0) {
      lines.push('LATEST RACE CONTROL:');
      for (const rc of raceState.raceControl.slice(0, 4)) {
        lines.push(`Lap ${rc.lapNumber ?? '-'}: ${rc.message}`);
      }
    }
  }

  if (strategy) {
    lines.push(
      `M2 STRATEGY (${strategy.circuit.name}, pace ${strategy.params.paceOffset >= 0 ? '+' : ''}${strategy.params.paceOffset.toFixed(2)}s, start ${strategy.params.startCompound ?? 'Any'}):`,
    );
    for (const s of strategy.strategies.slice(0, 3)) {
      lines.push(
        `#${s.rank} ${s.label} | Exp P${s.meanPosition.toFixed(2)} | Win ${(s.winProb * 100).toFixed(0)}% | Podium ${(s.podiumProb * 100).toFixed(0)}% | Mean ${s.meanTime.toFixed(1)}s`,
      );
    }
    if (strategy.pitWindow) {
      lines.push(
        `PIT WINDOW: Laps ${strategy.pitWindow.windowStart}-${strategy.pitWindow.windowEnd} (best ${strategy.pitWindow.bestLap})`,
      );
    }
  }

  return lines.join('\n');
}
