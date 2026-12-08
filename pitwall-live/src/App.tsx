import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { TimingTower } from './components/TimingTower';
import { StrategyPanel } from './components/StrategyPanel';
import { StrategistPanel } from './components/StrategistPanel';
import { useLiveVoice } from './hooks/useLiveVoice';
import { buildClientContextSummary, toDryCompound } from './utils/raceContext';
import type {
  AskResponse,
  ChatTurn,
  CircuitSummary,
  DryCompound,
  RaceState,
  StrategyApiResponse,
} from './types/pitwall';

const POLL_INTERVAL_MS = 15000;

export default function App() {
  const [raceState, setRaceState] = useState<RaceState | null>(null);
  const [loadingRace, setLoadingRace] = useState(true);
  const [raceError, setRaceError] = useState<string | null>(null);

  const [circuits, setCircuits] = useState<CircuitSummary[]>([]);
  const [selectedCircuit, setSelectedCircuit] = useState<string>('yas_marina');
  const [manualCircuitOverride, setManualCircuitOverride] = useState(false);

  const [selectedDriverNumber, setSelectedDriverNumber] = useState<number | null>(null);
  const [paceOffset, setPaceOffset] = useState<number>(0.0);
  const [startCompound, setStartCompound] = useState<DryCompound | null>(null);

  const [strategy, setStrategy] = useState<StrategyApiResponse | null>(null);
  const [loadingStrategy, setLoadingStrategy] = useState(true);
  const [strategyError, setStrategyError] = useState<string | null>(null);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [asking, setAsking] = useState(false);

  const manualCircuitRef = useRef(manualCircuitOverride);
  manualCircuitRef.current = manualCircuitOverride;

  const fetchCircuits = useCallback(async () => {
    try {
      const res = await fetch('/api/circuits');
      if (!res.ok) return;
      const data = (await res.json()) as { circuits: CircuitSummary[] };
      setCircuits(data.circuits ?? []);
    } catch {
      // handled gracefully
    }
  }, []);

  const fetchRaceState = useCallback(async (forceRefresh = false) => {
    setLoadingRace(true);
    try {
      const url = forceRefresh ? '/api/race-state?refresh=1' : '/api/race-state';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error ?? `HTTP ${res.status}`);
      }
      const nextState = data as RaceState;
      setRaceState(nextState);
      setRaceError(null);

      // Auto-detect circuit from OpenF1 unless user manually picked another circuit
      if (
        !manualCircuitRef.current &&
        nextState.session.matchedCircuitKey
      ) {
        setSelectedCircuit(nextState.session.matchedCircuitKey);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to reach /api/race-state.';
      setRaceError(msg);
    } finally {
      setLoadingRace(false);
    }
  }, []);

  // Load circuits + initial race state + 15-second auto-refresh
  useEffect(() => {
    void fetchCircuits();
    void fetchRaceState(false);

    const timer = window.setInterval(() => {
      void fetchRaceState(false);
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [fetchCircuits, fetchRaceState]);

  // Fetch M2 strategy whenever circuit, paceOffset, or startCompound changes
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoadingStrategy(true);
      setStrategyError(null);
      try {
        const params = new URLSearchParams({
          circuit: selectedCircuit,
          paceOffset: String(paceOffset),
          sims: '2000',
          seed: '42',
        });
        if (startCompound) {
          params.set('startCompound', startCompound);
        }
        const res = await fetch(`/api/strategy?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error ?? `HTTP ${res.status}`);
        }
        if (!cancelled) {
          setStrategy(data as StrategyApiResponse);
        }
      } catch (err) {
        if (!cancelled) {
          setStrategyError(
            err instanceof Error ? err.message : 'Strategy calculation failed.',
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingStrategy(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [selectedCircuit, paceOffset, startCompound]);

  const focalDriver = useMemo(() => {
    if (!raceState || selectedDriverNumber === null) return null;
    return (
      raceState.drivers.find((d) => d.driverNumber === selectedDriverNumber) ?? null
    );
  }, [raceState, selectedDriverNumber]);

  const handleSelectDriver = useCallback(
    (driverNumber: number) => {
      if (selectedDriverNumber === driverNumber) {
        setSelectedDriverNumber(null);
        setStartCompound(null);
        return;
      }
      setSelectedDriverNumber(driverNumber);
      const driver = raceState?.drivers.find((d) => d.driverNumber === driverNumber);
      if (driver) {
        const dry = toDryCompound(driver.compound);
        setStartCompound(dry);
      }
    },
    [raceState, selectedDriverNumber],
  );

  const handleCircuitChange = useCallback((circuitKey: string) => {
    setManualCircuitOverride(true);
    setSelectedCircuit(circuitKey);
  }, []);

  const handleResetDefaults = useCallback(() => {
    setManualCircuitOverride(false);
    setSelectedDriverNumber(null);
    setPaceOffset(0.0);
    setStartCompound(null);
    setSelectedCircuit(raceState?.session.matchedCircuitKey ?? 'yas_marina');
  }, [raceState]);

  const handleAsk = useCallback(
    async (question: string) => {
      const nowClock = new Date().toISOString().slice(11, 19);
      const userTurn: ChatTurn = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
        timestamp: nowClock,
      };
      setTurns((prev) => [...prev, userTurn]);
      setAsking(true);

      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            raceState,
            strategy,
            focalDriver,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error ?? `HTTP ${res.status}`);
        }
        const ans = data as AskResponse;
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: ans.answer,
            confidence: ans.confidence,
            completedRaceFlag: ans.completedRaceFlag,
            wordCount: ans.wordCount,
            model: ans.model,
            timestamp: new Date().toISOString().slice(11, 19),
          },
        ]);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach /api/ask.';
        setTurns((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            text: msg,
            timestamp: new Date().toISOString().slice(11, 19),
          },
        ]);
      } finally {
        setAsking(false);
      }
    },
    [raceState, strategy, focalDriver],
  );

  const voiceContextSummary = useMemo(
    () => buildClientContextSummary(raceState, strategy, focalDriver),
    [raceState, strategy, focalDriver],
  );

  const voice = useLiveVoice(voiceContextSummary);

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#E8ECF1] flex flex-col">
      <TopBar
        raceState={raceState}
        loadingRace={loadingRace}
        onRefresh={() => void fetchRaceState(true)}
        voiceStatus={voice.status}
        isMuted={voice.isMuted}
        onConnectVoice={() => void voice.connect()}
        onDisconnectVoice={voice.disconnect}
        onToggleMute={voice.toggleMute}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Live Timing Tower + Pit Stops + Race Control */}
          <div className="lg:col-span-7 min-w-0">
            <TimingTower
              raceState={raceState}
              loading={loadingRace}
              error={raceError}
              selectedDriverNumber={selectedDriverNumber}
              onSelectDriver={handleSelectDriver}
              onRetry={() => void fetchRaceState(true)}
            />
          </div>

          {/* Right Column: M2 Strategy Engine + Strategist Q&A & Voice */}
          <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
            <StrategyPanel
              circuits={circuits}
              selectedCircuit={selectedCircuit}
              paceOffset={paceOffset}
              startCompound={startCompound}
              focalDriver={focalDriver}
              strategy={strategy}
              loading={loadingStrategy}
              error={strategyError}
              onCircuitChange={handleCircuitChange}
              onPaceOffsetChange={setPaceOffset}
              onStartCompoundChange={setStartCompound}
              onResetDefaults={handleResetDefaults}
            />

            <StrategistPanel
              turns={turns}
              asking={asking}
              onAsk={handleAsk}
              voiceStatus={voice.status}
              isMuted={voice.isMuted}
              voiceError={voice.error}
              voiceModel={voice.liveModel}
              voiceLastSyncedAt={voice.lastSyncedAt}
              voiceTranscripts={voice.transcripts}
              onConnectVoice={() => void voice.connect()}
              onDisconnectVoice={voice.disconnect}
              onToggleMute={voice.toggleMute}
              onDismissVoiceError={voice.clearError}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
