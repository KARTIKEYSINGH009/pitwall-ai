export type DryCompound = 'S' | 'M' | 'H';
export type TyreCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET' | 'UNKNOWN';

export interface SessionInfo {
  sessionKey: number;
  meetingKey: number;
  sessionName: string;
  sessionType: string;
  circuitShortName: string;
  location: string;
  countryName: string;
  countryCode: string;
  year: number;
  dateStart: string;
  dateEnd: string;
  matchedCircuitKey: string | null;
}

export interface DriverTiming {
  position: number;
  driverNumber: number;
  acronym: string;
  fullName: string;
  teamName: string;
  teamColour: string;
  gapToLeader: string;
  interval: string;
  compound: TyreCompound;
  stintAge: number | null;
  stintNumber: number | null;
  pitStops: number;
  lastLapDuration: number | null;
  lapsCompleted: number | null;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
}

export interface PitStopRecord {
  lapNumber: number;
  driverNumber: number;
  acronym: string;
  teamName: string;
  pitDuration: number | null;
  stopDuration: number | null;
  compoundAfter: TyreCompound;
  date: string;
}

export interface RaceControlMessage {
  date: string;
  lapNumber: number | null;
  category: string;
  flag: string | null;
  scope: string | null;
  message: string;
}

export interface RaceState {
  status: 'live' | 'completed';
  isLive: boolean;
  statusMessage: string;
  fetchedAt: string;
  session: SessionInfo;
  lap: {
    current: number | null;
    total: number | null;
  };
  drivers: DriverTiming[];
  pitStops: PitStopRecord[];
  raceControl: RaceControlMessage[];
}

export interface CircuitSummary {
  key: string;
  name: string;
  laps: number;
  baseLap: number;
  pitLoss: number;
  scProb: number;
  vscProb: number;
  overtakeDifficulty: number;
  degFactor: number;
  maxStintLaps: number | null;
}

export interface StrategyStint {
  compound: DryCompound;
  laps: number;
}

export interface RankedStrategy {
  rank: number;
  label: string;
  compounds: DryCompound[];
  stints: StrategyStint[];
  stops: number;
  stopLaps: number[];
  deterministicTime: number;
  meanTime: number;
  p90Time: number;
  meanPosition: number;
  winProb: number;
  podiumProb: number;
  pointsProb: number;
  trafficRisk: number;
}

export interface PitWindowSummary {
  bestLap: number;
  windowStart: number;
  windowEnd: number;
  fromCompound: DryCompound;
  toCompound: DryCompound;
}

export interface StrategyApiResponse {
  circuit: CircuitSummary;
  params: {
    paceOffset: number;
    startCompound: DryCompound | null;
    sims: number;
    seed: number;
  };
  strategies: RankedStrategy[];
  pitWindow: PitWindowSummary | null;
  undercutPaybackLaps: number | null;
  explanation: string;
}

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface AskResponse {
  answer: string;
  confidence: ConfidenceLevel;
  completedRaceFlag: boolean;
  wordCount: number;
  model: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  confidence?: ConfidenceLevel;
  completedRaceFlag?: boolean;
  wordCount?: number;
  model?: string;
  timestamp: string;
}
