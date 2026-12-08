import { GoogleGenAI, Type } from '@google/genai';
import type {
  AskResponse,
  ConfidenceLevel,
  DriverTiming,
  RaceState,
  StrategyApiResponse,
} from '../src/types/pitwall';

export interface GeminiConfigError {
  ok: false;
  status: number;
  missingEnv: 'GEMINI_API_KEY' | 'GEMINI_MODEL';
  error: string;
}

export interface GeminiConfigOk {
  ok: true;
  apiKey: string;
  model: string;
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export function resolveGeminiAskConfig(): GeminiConfigOk | GeminiConfigError {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      missingEnv: 'GEMINI_API_KEY',
      error:
        'Missing GEMINI_API_KEY environment variable. Set GEMINI_API_KEY on the server to query the PitWall strategist.',
    };
  }

  const model = process.env.GEMINI_MODEL?.trim();
  if (!model || model === 'MY_GEMINI_MODEL') {
    return {
      ok: false,
      status: 503,
      missingEnv: 'GEMINI_MODEL',
      error:
        'Missing GEMINI_MODEL environment variable. Set GEMINI_MODEL (for example, gemini-4-hydrogen) on the server to query the PitWall strategist.',
    };
  }

  return { ok: true, apiKey, model };
}

export function buildRaceContextSummary(
  raceState: RaceState | null,
  strategy: StrategyApiResponse | null,
  focalDriver: DriverTiming | null = null,
): string {
  const lines: string[] = [];

  if (raceState) {
    lines.push(
      `SESSION STATUS: ${raceState.isLive ? 'LIVE RACE IN PROGRESS' : 'COMPLETED RACE (NOT LIVE)'}`,
    );
    lines.push(`STATUS NOTE: ${raceState.statusMessage}`);
    lines.push(
      `EVENT: ${raceState.session.year} ${raceState.session.countryName} ${raceState.session.sessionName} | Circuit: ${raceState.session.circuitShortName} (${raceState.session.location})`,
    );
    lines.push(
      `LAP: ${raceState.lap.current ?? 'Unknown'} / ${raceState.lap.total ?? 'Unknown'}`,
    );

    if (focalDriver) {
      lines.push(
        `FOCAL DRIVER: P${focalDriver.position} ${focalDriver.acronym} (${focalDriver.fullName}, ${focalDriver.teamName}) | Gap: ${focalDriver.gapToLeader} | Int: ${focalDriver.interval} | Tyre: ${focalDriver.compound} (age ${focalDriver.stintAge ?? '?'} laps) | Stops: ${focalDriver.pitStops} | Last lap: ${focalDriver.lastLapDuration ? `${focalDriver.lastLapDuration.toFixed(3)}s` : 'N/A'}`,
      );
    }

    const topDrivers = raceState.drivers.slice(0, 12);
    lines.push('TOP POSITIONS:');
    for (const d of topDrivers) {
      lines.push(
        `P${d.position} ${d.acronym} (${d.teamName}): gap ${d.gapToLeader}, int ${d.interval}, tyre ${d.compound} age ${d.stintAge ?? '?'}, stops ${d.pitStops}`,
      );
    }

    if (raceState.pitStops.length > 0) {
      lines.push('RECENT PIT STOPS:');
      for (const p of raceState.pitStops.slice(0, 8)) {
        lines.push(
          `Lap ${p.lapNumber}: ${p.acronym} -> ${p.compoundAfter} (pit ${p.pitDuration ? `${p.pitDuration.toFixed(1)}s` : 'N/A'})`,
        );
      }
    }

    if (raceControlSummary(raceState).length > 0) {
      lines.push('RECENT RACE CONTROL:');
      for (const rc of raceControlSummary(raceState)) {
        lines.push(rc);
      }
    }
  } else {
    lines.push('RACE STATE: Unavailable.');
  }

  if (strategy) {
    lines.push('');
    lines.push(
      `PITWALL M2 MONTE CARLO STRATEGY (${strategy.circuit.name}, ${strategy.circuit.laps} laps, pace offset ${strategy.params.paceOffset >= 0 ? '+' : ''}${strategy.params.paceOffset.toFixed(2)}s/lap, start compound ${strategy.params.startCompound ?? 'Any'}, ${strategy.params.sims} sims):`,
    );
    for (const s of strategy.strategies.slice(0, 3)) {
      lines.push(
        `#${s.rank} ${s.label} | Exp P${s.meanPosition.toFixed(2)} | Win ${(s.winProb * 100).toFixed(1)}% | Podium ${(s.podiumProb * 100).toFixed(1)}% | Points ${(s.pointsProb * 100).toFixed(1)}% | Mean ${s.meanTime.toFixed(1)}s | P90 ${s.p90Time.toFixed(1)}s | Traffic risk ${s.trafficRisk.toFixed(2)}`,
      );
    }
    if (strategy.pitWindow) {
      lines.push(
        `PIT WINDOW: Laps ${strategy.pitWindow.windowStart}-${strategy.pitWindow.windowEnd} (best lap ${strategy.pitWindow.bestLap}, ${strategy.pitWindow.fromCompound}->${strategy.pitWindow.toCompound})`,
      );
    }
    if (strategy.undercutPaybackLaps !== null) {
      lines.push(
        `UNDERCUT PAYBACK: ~${Math.round(strategy.undercutPaybackLaps)} laps`,
      );
    }
  }

  return lines.join('\n');
}

function raceControlSummary(raceState: RaceState): string[] {
  return raceState.raceControl.slice(0, 6).map((rc) => {
    const lapPart = rc.lapNumber !== null ? `Lap ${rc.lapNumber}` : 'Session';
    const flagPart = rc.flag ? `[${rc.flag}] ` : '';
    return `${lapPart}: ${flagPart}${rc.message}`;
  });
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function capWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(' ').replace(/[.,;:!?-]+$/, '')}.`;
}

export function buildStrategistSystemPrompt(isCompletedRace: boolean): string {
  return [
    'You are PitWall Live, a Formula 1 race strategy engineer on the pit wall.',
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using the telemetry, timing, race control, and PitWall M2 Monte Carlo strategy numbers provided in the user context. Never invent lap times, gaps, tyre ages, weather, penalties, or pit stops.',
    '2. If the question asks for data not present in the provided context, state plainly that it is not available in the current telemetry.',
    isCompletedRace
      ? '3. MANDATORY COMPLETED-RACE FLAG: The provided telemetry is from a COMPLETED race (no session is live). Explicitly state in your opening sentence that this data is from a completed session.'
      : '3. The provided telemetry is from a LIVE session. Reference the exact current lap and gaps.',
    '4. BREVITY CAP: Keep the entire answer strictly under 150 words. Use plain, direct race-engineer prose with zero emojis and zero markdown headings.',
    '5. CONFIDENCE LEVEL: Assess confidence as High (direct telemetry + Monte Carlo match), Medium (partial telemetry or tight strategy delta), or Low (missing key data in context).',
  ].join('\n');
}

export async function askStrategist(params: {
  question: string;
  raceState: RaceState | null;
  strategy: StrategyApiResponse | null;
  focalDriver?: DriverTiming | null;
}): Promise<AskResponse> {
  const config = resolveGeminiAskConfig();
  if (!config.ok) {
    const err = new Error(config.error) as Error & {
      status?: number;
      missingEnv?: string;
    };
    err.status = config.status;
    err.missingEnv = config.missingEnv;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const isCompletedRace = params.raceState ? !params.raceState.isLive : true;
  const contextSummary = buildRaceContextSummary(
    params.raceState,
    params.strategy,
    params.focalDriver ?? null,
  );

  const userPrompt = [
    '--- PROVIDED RACE STATE & M2 STRATEGY CONTEXT ---',
    contextSummary,
    '--- QUESTION ---',
    params.question.trim(),
  ].join('\n');

  const response = await ai.models.generateContent({
    model: config.model,
    contents: userPrompt,
    config: {
      systemInstruction: buildStrategistSystemPrompt(isCompletedRace),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description:
              'Direct pit-wall strategist answer grounded only in provided race state and strategy data, strictly capped at 150 words, no emojis.',
          },
          confidence: {
            type: Type.STRING,
            enum: ['High', 'Medium', 'Low'],
            description: 'Confidence level based on completeness of provided data.',
          },
          completedRaceFlag: {
            type: Type.BOOLEAN,
            description:
              'True if the provided race state is from a completed race rather than a live session.',
          },
        },
        required: ['answer', 'confidence', 'completedRaceFlag'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsed: {
    answer?: string;
    confidence?: string;
    completedRaceFlag?: boolean;
  };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = {
      answer: rawText,
      confidence: 'Medium',
      completedRaceFlag: isCompletedRace,
    };
  }

  const rawAnswer = (parsed.answer ?? rawText).trim();
  const cappedAnswer = capWords(rawAnswer, 150);
  const validConfidence: ConfidenceLevel =
    parsed.confidence === 'High' ||
    parsed.confidence === 'Medium' ||
    parsed.confidence === 'Low'
      ? parsed.confidence
      : 'Medium';

  return {
    answer: cappedAnswer,
    confidence: validConfidence,
    completedRaceFlag: isCompletedRace,
    wordCount: countWords(cappedAnswer),
    model: config.model,
  };
}
