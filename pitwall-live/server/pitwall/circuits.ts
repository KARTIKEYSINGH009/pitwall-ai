import type { CircuitSpec } from './models';

export const CIRCUITS: Record<string, CircuitSpec> = {
  bahrain: {
    key: 'bahrain',
    name: 'Bahrain (Sakhir)',
    laps: 57,
    baseLap: 93.0,
    pitLoss: 22.0,
    scProb: 0.45,
    vscProb: 0.35,
    overtakeDifficulty: 0.35,
    degFactor: 1.25,
    maxStintLaps: null,
  },
  jeddah: {
    key: 'jeddah',
    name: 'Jeddah Corniche',
    laps: 50,
    baseLap: 90.0,
    pitLoss: 21.0,
    scProb: 0.7,
    vscProb: 0.45,
    overtakeDifficulty: 0.55,
    degFactor: 0.8,
    maxStintLaps: null,
  },
  melbourne: {
    key: 'melbourne',
    name: 'Melbourne (Albert Park)',
    laps: 58,
    baseLap: 82.0,
    pitLoss: 21.0,
    scProb: 0.55,
    vscProb: 0.4,
    overtakeDifficulty: 0.55,
    degFactor: 0.85,
    maxStintLaps: null,
  },
  monaco: {
    key: 'monaco',
    name: 'Monaco',
    laps: 78,
    baseLap: 76.0,
    pitLoss: 19.0,
    scProb: 0.65,
    vscProb: 0.4,
    overtakeDifficulty: 0.98,
    degFactor: 0.5,
    maxStintLaps: null,
  },
  barcelona: {
    key: 'barcelona',
    name: 'Barcelona-Catalunya',
    laps: 66,
    baseLap: 79.0,
    pitLoss: 22.0,
    scProb: 0.3,
    vscProb: 0.3,
    overtakeDifficulty: 0.7,
    degFactor: 1.15,
    maxStintLaps: null,
  },
  silverstone: {
    key: 'silverstone',
    name: 'Silverstone',
    laps: 52,
    baseLap: 91.0,
    pitLoss: 19.0,
    scProb: 0.45,
    vscProb: 0.35,
    overtakeDifficulty: 0.4,
    degFactor: 1.0,
    maxStintLaps: null,
  },
  spa: {
    key: 'spa',
    name: 'Spa-Francorchamps',
    laps: 44,
    baseLap: 108.0,
    pitLoss: 20.0,
    scProb: 0.55,
    vscProb: 0.4,
    overtakeDifficulty: 0.35,
    degFactor: 0.9,
    maxStintLaps: null,
  },
  monza: {
    key: 'monza',
    name: 'Monza',
    laps: 53,
    baseLap: 83.0,
    pitLoss: 24.0,
    scProb: 0.4,
    vscProb: 0.35,
    overtakeDifficulty: 0.3,
    degFactor: 0.7,
    maxStintLaps: null,
  },
  singapore: {
    key: 'singapore',
    name: 'Singapore (Marina Bay)',
    laps: 62,
    baseLap: 97.0,
    pitLoss: 26.0,
    scProb: 0.85,
    vscProb: 0.55,
    overtakeDifficulty: 0.9,
    degFactor: 0.85,
    maxStintLaps: null,
  },
  suzuka: {
    key: 'suzuka',
    name: 'Suzuka',
    laps: 53,
    baseLap: 93.0,
    pitLoss: 20.0,
    scProb: 0.4,
    vscProb: 0.35,
    overtakeDifficulty: 0.6,
    degFactor: 1.1,
    maxStintLaps: null,
  },
  austin: {
    key: 'austin',
    name: 'Austin (COTA)',
    laps: 56,
    baseLap: 98.0,
    pitLoss: 21.0,
    scProb: 0.45,
    vscProb: 0.4,
    overtakeDifficulty: 0.45,
    degFactor: 1.05,
    maxStintLaps: null,
  },
  yas_marina: {
    key: 'yas_marina',
    name: 'Abu Dhabi (Yas Marina)',
    laps: 58,
    baseLap: 86.0,
    pitLoss: 22.0,
    scProb: 0.35,
    vscProb: 0.3,
    overtakeDifficulty: 0.65,
    degFactor: 0.9,
    maxStintLaps: null,
  },
  las_vegas: {
    key: 'las_vegas',
    name: 'Las Vegas (Strip Circuit)',
    laps: 50,
    baseLap: 95.0,
    pitLoss: 20.0,
    scProb: 0.33,
    vscProb: 0.67,
    overtakeDifficulty: 0.4,
    degFactor: 0.8,
    maxStintLaps: null,
  },
  lusail: {
    key: 'lusail',
    name: 'Lusail (Qatar)',
    laps: 57,
    baseLap: 84.0,
    pitLoss: 26.2,
    scProb: 0.75,
    vscProb: 0.5,
    overtakeDifficulty: 0.55,
    degFactor: 0.75,
    maxStintLaps: 27,
  },
};

export function getCircuit(key: string): CircuitSpec | null {
  const normalized = key.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return CIRCUITS[normalized] ?? null;
}

export function listCircuits(): CircuitSpec[] {
  return Object.values(CIRCUITS).sort((a, b) => a.name.localeCompare(b.name));
}

const CIRCUIT_MATCH_PATTERNS: Array<{ key: string; patterns: string[] }> = [
  { key: 'yas_marina', patterns: ['yas marina', 'abu dhabi'] },
  { key: 'lusail', patterns: ['lusail', 'losail', 'qatar'] },
  { key: 'las_vegas', patterns: ['las vegas', 'vegas'] },
  { key: 'bahrain', patterns: ['bahrain', 'sakhir'] },
  { key: 'jeddah', patterns: ['jeddah', 'saudi'] },
  { key: 'melbourne', patterns: ['melbourne', 'albert park'] },
  { key: 'monaco', patterns: ['monaco', 'monte carlo'] },
  { key: 'barcelona', patterns: ['barcelona', 'catalunya'] },
  { key: 'silverstone', patterns: ['silverstone'] },
  { key: 'spa', patterns: ['spa', 'francorchamps'] },
  { key: 'monza', patterns: ['monza'] },
  { key: 'singapore', patterns: ['singapore', 'marina bay'] },
  { key: 'suzuka', patterns: ['suzuka'] },
  { key: 'austin', patterns: ['austin', 'cota', 'americas'] },
];

export function matchCircuitFromOpenF1(
  circuitShortName?: string | null,
  location?: string | null,
  countryName?: string | null,
): string | null {
  const haystack = [circuitShortName, location, countryName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  for (const entry of CIRCUIT_MATCH_PATTERNS) {
    if (entry.patterns.some((p) => haystack.includes(p))) {
      return entry.key;
    }
  }
  return null;
}
