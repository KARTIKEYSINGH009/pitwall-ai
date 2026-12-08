import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCompactRaceState } from './server/openf1';
import { getCircuit, listCircuits } from './server/pitwall/circuits';
import { recommend } from './server/pitwall/strategist';
import {
  explain,
  firstStopWindow,
  undercutPaybackLaps,
} from './server/pitwall/explain';
import { askStrategist, getGeminiApiKey } from './server/gemini';
import { attachLiveVoiceServer } from './server/liveVoice';
import type {
  DryCompound,
  RankedStrategy,
  StrategyApiResponse,
} from './src/types/pitwall';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function parseStartCompound(raw: unknown): DryCompound | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'S' || upper === 'SOFT') return 'S';
  if (upper === 'M' || upper === 'MEDIUM') return 'M';
  if (upper === 'H' || upper === 'HARD') return 'H';
  return null;
}

function parseFiniteNumber(raw: unknown, fallback: number, min: number, max: number): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Step 2: Live/Latest OpenF1 compact race state
  app.get('/api/race-state', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const state = await getCompactRaceState(forceRefresh);
      res.json(state);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch OpenF1 race state.';
      res.status(502).json({
        error: `Unable to load real telemetry from OpenF1: ${message}`,
      });
    }
  });

  // Built-in PitWall M2 circuit table
  app.get('/api/circuits', (_req, res) => {
    res.json({ circuits: listCircuits() });
  });

  // Step 3: PitWall M2 Monte Carlo strategy recommendation
  const handleStrategy = (
    input: {
      circuit?: unknown;
      paceOffset?: unknown;
      pace_offset?: unknown;
      startCompound?: unknown;
      start_compound?: unknown;
      sims?: unknown;
      seed?: unknown;
    },
    res: express.Response,
  ) => {
    const circuitKey =
      typeof input.circuit === 'string' && input.circuit.trim()
        ? input.circuit.trim()
        : 'yas_marina';

    const circuit = getCircuit(circuitKey);
    if (!circuit) {
      res.status(400).json({
        error: `Unknown circuit '${circuitKey}'. Available circuits: ${listCircuits()
          .map((c) => c.key)
          .join(', ')}.`,
      });
      return;
    }

    const paceOffset = parseFiniteNumber(
      input.paceOffset ?? input.pace_offset,
      0.0,
      -3.0,
      5.0,
    );
    const startCompound = parseStartCompound(
      input.startCompound ?? input.start_compound,
    );
    const sims = Math.round(parseFiniteNumber(input.sims, 2000, 100, 10000));
    const seed = Math.round(parseFiniteNumber(input.seed, 42, 1, 999999));

    const results = recommend(circuit, paceOffset, startCompound, sims, seed);
    if (results.length === 0) {
      res.status(400).json({
        error: 'No legal dry-race strategies match the requested parameters.',
      });
      return;
    }

    const ranked: RankedStrategy[] = results.map((r, idx) => ({
      rank: idx + 1,
      label: r.strategy.label(),
      compounds: r.strategy.stints.map((s) => s.compound),
      stints: r.strategy.stints.map((s) => ({ compound: s.compound, laps: s.laps })),
      stops: r.strategy.stops,
      stopLaps: r.strategy.stopLaps,
      deterministicTime: Number(r.deterministicTime.toFixed(2)),
      meanTime: Number(r.meanTime.toFixed(1)),
      p90Time: Number(r.p90Time.toFixed(1)),
      meanPosition: Number(r.meanPosition.toFixed(2)),
      winProb: Number(r.winProb.toFixed(4)),
      podiumProb: Number(r.podiumProb.toFixed(4)),
      pointsProb: Number(r.pointsProb.toFixed(4)),
      trafficRisk: r.trafficRisk,
    }));

    const best = results[0];
    const runnerUp = results.length > 1 ? results[1] : null;
    const window = firstStopWindow(best.strategy, circuit, paceOffset);
    const payback =
      best.strategy.stops >= 1
        ? undercutPaybackLaps(
            circuit,
            best.strategy.stints[0].compound,
            best.strategy.stints[1].compound,
          )
        : null;

    const payload: StrategyApiResponse = {
      circuit,
      params: {
        paceOffset,
        startCompound,
        sims,
        seed,
      },
      strategies: ranked,
      pitWindow: window,
      undercutPaybackLaps: payback === null ? null : Number(payback.toFixed(1)),
      explanation: explain(best, runnerUp, circuit, paceOffset, sims),
    };

    res.json(payload);
  };

  app.get('/api/strategy', (req, res) => {
    handleStrategy(req.query, res);
  });

  app.post('/api/strategy', (req, res) => {
    handleStrategy(req.body ?? {}, res);
  });

  // Step 4: Grounded Gemini race strategist endpoint
  app.post('/api/ask', async (req, res) => {
    const body = req.body ?? {};
    const question =
      typeof body.question === 'string' ? body.question.trim() : '';

    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }
    if (question.length > 1000) {
      res.status(400).json({ error: 'Question must be under 1000 characters.' });
      return;
    }

    try {
      const result = await askStrategist({
        question,
        raceState: body.raceState ?? null,
        strategy: body.strategy ?? null,
        focalDriver: body.focalDriver ?? null,
      });
      res.json(result);
    } catch (err) {
      const errorObj = err as Error & { status?: number; missingEnv?: string };
      const status = errorObj.status ?? 502;
      res.status(status).json({
        error: errorObj.message || 'Failed to get strategist answer from Gemini.',
        missingEnv: errorObj.missingEnv ?? null,
      });
    }
  });

  const server = http.createServer(app);

  // Step 6: Gemini Live API voice WebSocket bridge (/ws/live)
  attachLiveVoiceServer(server);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PitWall Live listening on http://0.0.0.0:${PORT}`);
    if (!getGeminiApiKey()) {
      console.warn('Warning: GEMINI_API_KEY is not set. The text strategist (/api/ask) and voice (/ws/live) will return an error until it is set.');
    }
    const geminiModel = process.env.GEMINI_MODEL?.trim();
    if (!geminiModel || geminiModel === 'MY_GEMINI_MODEL') {
      console.warn('Warning: GEMINI_MODEL is not set. The text strategist (/api/ask) will return an error until it is set.');
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start PitWall Live server:', err);
  process.exit(1);
});
