import { getCircuit, matchCircuitFromOpenF1 } from './pitwall/circuits';
import type {
  DriverTiming,
  PitStopRecord,
  RaceControlMessage,
  RaceState,
  TyreCompound,
} from '../src/types/pitwall';

const OPENF1_BASE = 'https://api.openf1.org/v1';
const FETCH_TIMEOUT_MS = 9000;

interface OpenF1Session {
  session_key: number;
  meeting_key: number;
  session_name: string;
  session_type: string;
  circuit_short_name: string;
  location: string;
  country_name: string;
  country_code: string;
  year: number;
  date_start: string;
  date_end: string | null;
}

interface OpenF1Driver {
  driver_number: number;
  name_acronym: string;
  full_name: string;
  team_name: string | null;
  team_colour: string | null;
}

interface OpenF1Position {
  driver_number: number;
  position: number;
  date: string;
}

interface OpenF1Interval {
  driver_number: number;
  gap_to_leader: number | string | null;
  interval: number | string | null;
  date: string;
}

interface OpenF1Stint {
  driver_number: number;
  stint_number: number;
  lap_start: number;
  lap_end: number | null;
  compound: string | null;
  tyre_age_at_start: number | null;
}

interface OpenF1Pit {
  driver_number: number;
  lap_number: number;
  pit_duration: number | null;
  stop_duration: number | null;
  date: string;
}

interface OpenF1Lap {
  driver_number: number;
  lap_number: number;
  lap_duration: number | null;
}

interface OpenF1RaceControl {
  date: string;
  lap_number: number | null;
  category: string | null;
  flag: string | null;
  scope: string | null;
  message: string | null;
}

interface OpenF1SessionResult {
  position: number | null;
  driver_number: number;
  number_of_laps: number | null;
  gap_to_leader: number | string | null;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
}

function normalizeCompound(raw?: string | null): TyreCompound {
  if (!raw) return 'UNKNOWN';
  const upper = raw.trim().toUpperCase();
  if (upper === 'SOFT' || upper === 'S') return 'SOFT';
  if (upper === 'MEDIUM' || upper === 'M') return 'MEDIUM';
  if (upper === 'HARD' || upper === 'H') return 'HARD';
  if (upper === 'INTERMEDIATE' || upper === 'INTER' || upper === 'I') return 'INTERMEDIATE';
  if (upper === 'WET' || upper === 'W') return 'WET';
  return 'UNKNOWN';
}

function formatGapValue(value: number | string | null | undefined, isLeader: boolean): string {
  if (isLeader) return 'LEADER';
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—';
    if (value === 0) return '0.000s';
    return `+${value.toFixed(3)}s`;
  }
  const str = String(value).trim();
  if (!str) return '—';
  const num = Number(str);
  if (Number.isFinite(num)) {
    return num === 0 ? '0.000s' : `+${num.toFixed(3)}s`;
  }
  return str;
}

const MIN_REQUEST_INTERVAL_MS = 380;
let lastRequestStartMs = 0;
let pacingChain: Promise<void> = Promise.resolve();

function schedulePacedSlot(): Promise<void> {
  const next = pacingChain.then(async () => {
    const now = Date.now();
    const waitMs = Math.max(0, lastRequestStartMs + MIN_REQUEST_INTERVAL_MS - now);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastRequestStartMs = Date.now();
  });
  pacingChain = next.catch(() => {});
  return next;
}

async function fetchJsonWithRetry<T>(
  url: string,
  label: string,
  allowNotFound: boolean,
): Promise<T[]> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await schedulePacedSlot();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (res.status === 404 && allowNotFound) {
        return [];
      }

      if (res.status === 429 && attempt < maxAttempts) {
        const backoffMs = 650 * attempt;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }

      if (!res.ok) {
        throw new Error(`OpenF1 ${label} returned HTTP ${res.status}`);
      }

      const payload = await res.json();
      return Array.isArray(payload) ? (payload as T[]) : [];
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`OpenF1 ${label} rate-limited after retries`);
}

async function fetchOpenF1<T>(
  endpoint: string,
  params: Record<string, string | number>,
  allowNotFound = true,
): Promise<T[]> {
  const safeEndpoint = endpoint.replace(/[^a-z_]/gi, '');
  const url = new URL(`${OPENF1_BASE}/${safeEndpoint}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }
  return fetchJsonWithRetry<T>(url.toString(), safeEndpoint, allowNotFound);
}

async function fetchOpenF1WithRawQuery<T>(
  endpoint: string,
  rawQuery: string,
  allowNotFound = true,
): Promise<T[]> {
  // Strictly pinned to OPENF1_BASE with validated endpoint name
  const safeEndpoint = endpoint.replace(/[^a-z_]/gi, '');
  const url = `${OPENF1_BASE}/${safeEndpoint}?${rawQuery}`;
  return fetchJsonWithRetry<T>(url, safeEndpoint, allowNotFound);
}

function determineIsLive(session: OpenF1Session, raceControl: OpenF1RaceControl[]): boolean {
  const nowMs = Date.now();
  const startMs = Date.parse(session.date_start);
  const endMs = session.date_end ? Date.parse(session.date_end) : NaN;

  if (!Number.isFinite(startMs) || nowMs < startMs) {
    return false;
  }

  const hasChequered = raceControl.some(
    (rc) =>
      (rc.flag && rc.flag.toUpperCase() === 'CHEQUERED') ||
      (rc.message && rc.message.toUpperCase().includes('CHEQUERED')),
  );

  // If official end time has passed by > 15 min, session is completed
  if (Number.isFinite(endMs) && nowMs > endMs + 15 * 60 * 1000) {
    return false;
  }

  if (hasChequered && Number.isFinite(endMs) && nowMs > endMs) {
    return false;
  }

  // Within scheduled window (or open-ended active session)
  return !hasChequered;
}

interface CacheEntry {
  data: RaceState;
  expiresAt: number;
  fetchedAtMs: number;
}

let cachedState: CacheEntry | null = null;
let inflightPromise: Promise<RaceState> | null = null;

export async function getCompactRaceState(forceRefresh = false): Promise<RaceState> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedState &&
    now < cachedState.expiresAt
  ) {
    return cachedState.data;
  }

  // Guard against forced-refresh hammering (minimum 3 seconds between upstream calls)
  if (forceRefresh && cachedState && now - cachedState.fetchedAtMs < 3000) {
    return cachedState.data;
  }

  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = fetchCompactRaceStateFromOpenF1()
    .then((state) => {
      const ttlMs = state.isLive ? 8000 : 60000;
      cachedState = {
        data: state,
        expiresAt: Date.now() + ttlMs,
        fetchedAtMs: Date.now(),
      };
      return state;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

async function fetchCompactRaceStateFromOpenF1(): Promise<RaceState> {
  const sessions = await fetchOpenF1<OpenF1Session>(
    'sessions',
    { session_key: 'latest' },
    false,
  );

  if (sessions.length === 0) {
    throw new Error('OpenF1 returned no sessions.');
  }

  const session = sessions[sessions.length - 1];
  const sessionKey = session.session_key;

  const [driversRaw, positionsRaw, stintsRaw, pitRaw, raceControlRaw] =
    await Promise.all([
      fetchOpenF1<OpenF1Driver>('drivers', { session_key: sessionKey }),
      fetchOpenF1<OpenF1Position>('position', { session_key: sessionKey }),
      fetchOpenF1<OpenF1Stint>('stints', { session_key: sessionKey }),
      fetchOpenF1<OpenF1Pit>('pit', { session_key: sessionKey }),
      fetchOpenF1<OpenF1RaceControl>('race_control', { session_key: sessionKey }),
    ]);

  const isLive = determineIsLive(session, raceControlRaw);

  // Determine current lap from stints first so we only fetch the last 2 laps
  let maxLapFromStints = 0;
  for (const s of stintsRaw) {
    if (typeof s.lap_end === 'number' && s.lap_end > maxLapFromStints) {
      maxLapFromStints = s.lap_end;
    }
    if (typeof s.lap_start === 'number' && s.lap_start > maxLapFromStints) {
      maxLapFromStints = s.lap_start;
    }
  }
  for (const rc of raceControlRaw) {
    if (typeof rc.lap_number === 'number' && rc.lap_number > maxLapFromStints) {
      maxLapFromStints = rc.lap_number;
    }
  }

  // Fetch session_result (for completed sessions) + windowed intervals + recent laps in parallel
  const recentLapFloor = Math.max(1, maxLapFromStints - 2);
  let intervalWindowIso: string;
  if (isLive) {
    intervalWindowIso = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  } else {
    const endAnchor = session.date_end
      ? Date.parse(session.date_end)
      : Date.now();
    const safeAnchor = Number.isFinite(endAnchor) ? endAnchor : Date.now();
    // Use last position timestamp if earlier than date_end to hit real finish window
    let lastPosMs = safeAnchor;
    for (const p of positionsRaw) {
      const t = Date.parse(p.date);
      if (Number.isFinite(t) && t > lastPosMs) {
        lastPosMs = t;
      }
    }
    const anchor = Math.min(safeAnchor, lastPosMs);
    intervalWindowIso = new Date(anchor - 12 * 60 * 1000).toISOString();
  }

  const [sessionResultRaw, intervalsRaw, recentLapsRaw] = await Promise.all([
    isLive
      ? Promise.resolve([] as OpenF1SessionResult[])
      : fetchOpenF1<OpenF1SessionResult>('session_result', {
          session_key: sessionKey,
        }),
    fetchOpenF1WithRawQuery<OpenF1Interval>(
      'intervals',
      `session_key=${encodeURIComponent(String(sessionKey))}&date>=${encodeURIComponent(intervalWindowIso)}`,
    ).catch(() => [] as OpenF1Interval[]),
    maxLapFromStints > 0
      ? fetchOpenF1WithRawQuery<OpenF1Lap>(
          'laps',
          `session_key=${encodeURIComponent(String(sessionKey))}&lap_number>=${encodeURIComponent(String(recentLapFloor))}`,
        ).catch(() => [] as OpenF1Lap[])
      : Promise.resolve([] as OpenF1Lap[]),
  ]);

  // Index drivers
  const driverMap = new Map<number, OpenF1Driver>();
  for (const d of driversRaw) {
    driverMap.set(d.driver_number, d);
  }

  // Latest position per driver
  const latestPosMap = new Map<number, { position: number; date: string }>();
  for (const p of positionsRaw) {
    const prev = latestPosMap.get(p.driver_number);
    if (!prev || p.date >= prev.date) {
      latestPosMap.set(p.driver_number, { position: p.position, date: p.date });
    }
  }

  // Session result map (official classification when session is completed)
  const resultMap = new Map<number, OpenF1SessionResult>();
  let maxLapFromResults = 0;
  for (const r of sessionResultRaw) {
    resultMap.set(r.driver_number, r);
    if (typeof r.number_of_laps === 'number' && r.number_of_laps > maxLapFromResults) {
      maxLapFromResults = r.number_of_laps;
    }
  }

  // Latest interval per driver
  const latestIntervalMap = new Map<number, OpenF1Interval>();
  for (const iv of intervalsRaw) {
    const prev = latestIntervalMap.get(iv.driver_number);
    if (!prev || iv.date >= prev.date) {
      latestIntervalMap.set(iv.driver_number, iv);
    }
  }

  // Stints per driver (sorted by stint_number)
  const stintsByDriver = new Map<number, OpenF1Stint[]>();
  for (const s of stintsRaw) {
    const list = stintsByDriver.get(s.driver_number) ?? [];
    list.push(s);
    stintsByDriver.set(s.driver_number, list);
  }
  for (const list of stintsByDriver.values()) {
    list.sort((a, b) => a.stint_number - b.stint_number);
  }

  // Pit stop counts per driver
  const pitCountByDriver = new Map<number, number>();
  for (const p of pitRaw) {
    pitCountByDriver.set(
      p.driver_number,
      (pitCountByDriver.get(p.driver_number) ?? 0) + 1,
    );
  }

  // Latest timed lap per driver
  const latestLapByDriver = new Map<number, OpenF1Lap>();
  let maxLapFromLaps = 0;
  for (const l of recentLapsRaw) {
    if (l.lap_number > maxLapFromLaps) maxLapFromLaps = l.lap_number;
    const prev = latestLapByDriver.get(l.driver_number);
    if (
      l.lap_duration !== null &&
      (!prev || l.lap_number > prev.lap_number)
    ) {
      latestLapByDriver.set(l.driver_number, l);
    }
  }

  const currentLap =
    Math.max(maxLapFromResults, maxLapFromLaps, maxLapFromStints) || null;
  const matchedCircuitKey = matchCircuitFromOpenF1(
    session.circuit_short_name,
    session.location,
    session.country_name,
  );
  const matchedCircuit = matchedCircuitKey ? getCircuit(matchedCircuitKey) : null;
  const totalLaps =
    session.session_type.toLowerCase() === 'race' && matchedCircuit
      ? matchedCircuit.laps
      : currentLap;

  // Assemble drivers list
  const allDriverNums = new Set<number>([
    ...driverMap.keys(),
    ...latestPosMap.keys(),
    ...resultMap.keys(),
  ]);

  const rawRows: Array<{
    sortPos: number;
    numericGap: number | null;
    driver: DriverTiming;
  }> = [];

  for (const num of allDriverNums) {
    const info = driverMap.get(num);
    const posRec = latestPosMap.get(num);
    const resRec = resultMap.get(num);
    const ivRec = latestIntervalMap.get(num);
    const stints = stintsByDriver.get(num) ?? [];
    const latestStint = stints.length > 0 ? stints[stints.length - 1] : null;
    const lastLap = latestLapByDriver.get(num);

    const pos = resRec?.position ?? posRec?.position ?? 99;
    const isLeader = pos === 1;
    const dnf = resRec?.dnf ?? false;
    const dns = resRec?.dns ?? false;
    const dsq = resRec?.dsq ?? false;

    const rawGap =
      !isLive && resRec && resRec.gap_to_leader !== null && resRec.gap_to_leader !== undefined
        ? resRec.gap_to_leader
        : ivRec?.gap_to_leader ?? null;

    const numericGap =
      typeof rawGap === 'number' && Number.isFinite(rawGap) ? rawGap : null;

    let gapStr = formatGapValue(rawGap, isLeader);
    if (dsq) gapStr = 'DSQ';
    else if (dns) gapStr = 'DNS';
    else if (dnf) gapStr = 'DNF';

    const intervalStr = isLeader
      ? '—'
      : dnf || dns || dsq
        ? '—'
        : formatGapValue(ivRec?.interval ?? null, false);

    let stintAge: number | null = null;
    if (latestStint) {
      const startAge = latestStint.tyre_age_at_start ?? 0;
      const stintEnd = latestStint.lap_end ?? currentLap ?? latestStint.lap_start;
      const lapsRun = Math.max(0, stintEnd - latestStint.lap_start + 1);
      stintAge = startAge + lapsRun;
    }

    const pitStops =
      pitCountByDriver.get(num) ?? Math.max(0, stints.length - 1);

    rawRows.push({
      sortPos: pos,
      numericGap,
      driver: {
        position: pos,
        driverNumber: num,
        acronym: info?.name_acronym ?? `#${num}`,
        fullName: info?.full_name ?? `Driver #${num}`,
        teamName: info?.team_name ?? 'Unknown Team',
        teamColour: info?.team_colour ? `#${info.team_colour.replace(/^#/, '')}` : '#525B6B',
        gapToLeader: gapStr,
        interval: intervalStr,
        compound: normalizeCompound(latestStint?.compound),
        stintAge,
        stintNumber: latestStint?.stint_number ?? null,
        pitStops,
        lastLapDuration: lastLap?.lap_duration ?? null,
        lapsCompleted: resRec?.number_of_laps ?? latestStint?.lap_end ?? null,
        dnf,
        dns,
        dsq,
      },
    });
  }

  rawRows.sort((a, b) => {
    if (a.sortPos !== b.sortPos) return a.sortPos - b.sortPos;
    return a.driver.driverNumber - b.driver.driverNumber;
  });

  // Derive missing interval from consecutive numeric gaps (exact subtraction, never fabricated)
  for (let i = 1; i < rawRows.length; i++) {
    const curr = rawRows[i];
    const prev = rawRows[i - 1];
    if (
      curr.driver.interval === '—' &&
      !curr.driver.dnf &&
      !curr.driver.dns &&
      !curr.driver.dsq &&
      curr.numericGap !== null &&
      prev.numericGap !== null
    ) {
      const diff = curr.numericGap - prev.numericGap;
      if (diff >= 0 && Number.isFinite(diff)) {
        curr.driver.interval = `+${diff.toFixed(3)}s`;
      }
    }
  }

  // Pit stop records (most recent first)
  const pitStops: PitStopRecord[] = pitRaw
    .map((p) => {
      const info = driverMap.get(p.driver_number);
      const stints = stintsByDriver.get(p.driver_number) ?? [];
      const nextStint = stints.find(
        (st) => st.lap_start === p.lap_number + 1 || st.lap_start === p.lap_number,
      );
      return {
        lapNumber: p.lap_number,
        driverNumber: p.driver_number,
        acronym: info?.name_acronym ?? `#${p.driver_number}`,
        teamName: info?.team_name ?? 'Unknown',
        pitDuration: p.pit_duration,
        stopDuration: p.stop_duration,
        compoundAfter: normalizeCompound(nextStint?.compound),
        date: p.date,
      };
    })
    .sort((a, b) => b.lapNumber - a.lapNumber || b.date.localeCompare(a.date));

  // Race control messages (most recent first, compact latest 30)
  const raceControl: RaceControlMessage[] = raceControlRaw
    .filter((rc) => rc.message && rc.message.trim().length > 0)
    .map((rc) => ({
      date: rc.date,
      lapNumber: rc.lap_number,
      category: rc.category ?? 'Control',
      flag: rc.flag ?? null,
      scope: rc.scope ?? null,
      message: (rc.message ?? '').trim(),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 30);

  const statusMessage = isLive
    ? `Live F1 session in progress: ${session.year} ${session.country_name} ${session.session_name} at ${session.circuit_short_name}.`
    : `No F1 session is currently live. Showing latest completed session: ${session.year} ${session.country_name} ${session.session_name} at ${session.circuit_short_name}.`;

  return {
    status: isLive ? 'live' : 'completed',
    isLive,
    statusMessage,
    fetchedAt: new Date().toISOString(),
    session: {
      sessionKey: session.session_key,
      meetingKey: session.meeting_key,
      sessionName: session.session_name,
      sessionType: session.session_type,
      circuitShortName: session.circuit_short_name,
      location: session.location,
      countryName: session.country_name,
      countryCode: session.country_code,
      year: session.year,
      dateStart: session.date_start,
      dateEnd: session.date_end ?? '',
      matchedCircuitKey,
    },
    lap: {
      current: currentLap,
      total: totalLaps,
    },
    drivers: rawRows.map((r) => r.driver),
    pitStops,
    raceControl,
  };
}
