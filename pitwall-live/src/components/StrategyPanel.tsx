import type {
  CircuitSummary,
  DriverTiming,
  DryCompound,
  StrategyApiResponse,
} from '../types/pitwall';
import { getTyreVisual } from '../utils/raceContext';

interface StrategyPanelProps {
  circuits: CircuitSummary[];
  selectedCircuit: string;
  paceOffset: number;
  startCompound: DryCompound | null;
  focalDriver: DriverTiming | null;
  strategy: StrategyApiResponse | null;
  loading: boolean;
  error: string | null;
  onCircuitChange: (circuitKey: string) => void;
  onPaceOffsetChange: (offset: number) => void;
  onStartCompoundChange: (compound: DryCompound | null) => void;
  onResetDefaults: () => void;
}

const START_COMPOUND_OPTIONS: Array<{ value: DryCompound | null; label: string }> = [
  { value: null, label: 'Any' },
  { value: 'S', label: 'S' },
  { value: 'M', label: 'M' },
  { value: 'H', label: 'H' },
];

export function StrategyPanel({
  circuits,
  selectedCircuit,
  paceOffset,
  startCompound,
  focalDriver,
  strategy,
  loading,
  error,
  onCircuitChange,
  onPaceOffsetChange,
  onStartCompoundChange,
  onResetDefaults,
}: StrategyPanelProps) {
  const topThree = strategy?.strategies.slice(0, 3) ?? [];

  return (
    <section
      aria-label="PitWall M2 Monte Carlo Strategy"
      className="bg-[#13161C] border border-[#232833] flex flex-col"
    >
      {/* Panel Header */}
      <div className="px-4 py-2.5 border-b border-[#232833] bg-[#101319] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-wide text-[#E8ECF1]">
            M2 MONTE CARLO STRATEGY
          </h2>
          <p className="text-[11px] text-[#8B95A5] truncate">
            {focalDriver
              ? `Focal car: P${focalDriver.position} ${focalDriver.acronym} (#${focalDriver.driverNumber}, ${focalDriver.teamName})`
              : 'Reference car · 2,000 shared random futures'}
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="px-2.5 py-1 text-[11px] font-medium bg-[#1A1E27] border border-[#2A3140] text-[#CBD5E1] hover:bg-[#232833] cursor-pointer whitespace-nowrap shrink-0"
        >
          Reset M2
        </button>
      </div>

      {/* Controls Bar */}
      <div className="px-4 py-3 border-b border-[#232833] grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#11141A]">
        <div>
          <label
            htmlFor="circuit-select"
            className="block text-[11px] font-mono-tabular text-[#8B95A5] mb-1"
          >
            CIRCUIT
          </label>
          <select
            id="circuit-select"
            value={selectedCircuit}
            onChange={(e) => onCircuitChange(e.target.value)}
            className="w-full bg-[#1A1E27] border border-[#2A3140] text-[#E8ECF1] text-xs px-2.5 py-1.5 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#DC2626]"
          >
            {circuits.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name} ({c.laps}L)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pace-offset-input"
            className="block text-[11px] font-mono-tabular text-[#8B95A5] mb-1"
          >
            PACE OFFSET (S/LAP)
          </label>
          <div className="flex items-center">
            <button
              type="button"
              aria-label="Decrease pace offset"
              onClick={() =>
                onPaceOffsetChange(Math.max(-2.0, Number((paceOffset - 0.1).toFixed(1))))
              }
              className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[#1A1E27] border border-[#2A3140] text-[#E8ECF1] hover:bg-[#232833] cursor-pointer"
            >
              -
            </button>
            <input
              id="pace-offset-input"
              type="number"
              step="0.1"
              min="-2"
              max="3"
              value={paceOffset}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  onPaceOffsetChange(Math.max(-2, Math.min(3, v)));
                }
              }}
              className="w-full text-center font-mono-tabular text-xs bg-[#0B0D10] border-y border-[#2A3140] text-[#E8ECF1] py-1.5 focus-visible:outline-none"
            />
            <button
              type="button"
              aria-label="Increase pace offset"
              onClick={() =>
                onPaceOffsetChange(Math.min(3.0, Number((paceOffset + 0.1).toFixed(1))))
              }
              className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[#1A1E27] border border-[#2A3140] text-[#E8ECF1] hover:bg-[#232833] cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-mono-tabular text-[#8B95A5] mb-1">
            START TYRE
          </span>
          <div className="grid grid-cols-4 border border-[#2A3140] bg-[#0B0D10]">
            {START_COMPOUND_OPTIONS.map((opt) => {
              const active = startCompound === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onStartCompoundChange(opt.value)}
                  className={`py-1.5 text-xs font-mono-tabular font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#DC2626] text-white'
                      : 'text-[#8B95A5] hover:text-[#E8ECF1] hover:bg-[#1A1E27]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="px-4 py-3 text-xs text-[#FCA5A5] bg-[#1A1214] border-b border-[#3F1D24]">
          {error}
        </div>
      )}

      {/* Top 3 Ranked Strategies */}
      <div className="divide-y divide-[#1D222C]" data-testid="strategy-list">
        {loading && topThree.length === 0 ? (
          <div className="p-4 space-y-3">
            <div className="h-16 bg-[#1A1E27]" />
            <div className="h-16 bg-[#1A1E27]" />
            <div className="h-16 bg-[#1A1E27]" />
          </div>
        ) : (
          topThree.map((item) => {
            const totalLaps = strategy?.circuit.laps ?? 58;
            const isTop = item.rank === 1;
            return (
              <div
                key={item.label}
                className={`px-4 py-3 ${isTop ? 'bg-[#171C26]' : 'bg-[#13161C]'}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono-tabular text-xs font-bold ${
                        isTop ? 'text-[#F87171]' : 'text-[#8B95A5]'
                      }`}
                    >
                      #{item.rank}
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold text-[#E8ECF1]">
                      {item.compounds.join('-')}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#8B95A5]">
                      Pit {item.stopLaps.length === 1 ? 'lap' : 'laps'}{' '}
                      <strong className="text-[#E8ECF1] font-semibold">
                        {item.stopLaps.join(', ')}
                      </strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono-tabular">
                    <span className="text-[#E8ECF1] font-semibold">
                      Exp P{(Math.round(item.meanPosition * 10) / 10).toFixed(1)}
                    </span>
                    <span className="text-[#CBD5E1]">
                      Win {Math.round(item.winProb * 100)}%
                    </span>
                    <span className="text-[#CBD5E1]">
                      Pod {Math.round(item.podiumProb * 100)}%
                    </span>
                  </div>
                </div>

                {/* Flat Stint Timeline Bar */}
                <div className="mt-2 flex w-full h-2 bg-[#0B0D10] gap-px">
                  {item.stints.map((stint, sIdx) => {
                    const visual = getTyreVisual(stint.compound);
                    const pct = (stint.laps / totalLaps) * 100;
                    return (
                      <div
                        key={`${stint.compound}-${sIdx}`}
                        style={{
                          width: `${pct}%`,
                          backgroundColor: visual.barHex,
                        }}
                        title={`${visual.label}: ${stint.laps} laps`}
                      />
                    );
                  })}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#8B95A5]">
                  <span>
                    {item.stints.map((s) => `${s.compound} ${s.laps}L`).join(' · ')}
                  </span>
                  <span>
                    Mean {item.meanTime.toFixed(1)}s · P90 {item.p90Time.toFixed(1)}s ·
                    Traffic {item.trafficRisk.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pit Window & Undercut Summary */}
      {strategy && (
        <div className="px-4 py-2.5 border-t border-[#232833] bg-[#101319] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#8B95A5]">
          {strategy.pitWindow ? (
            <span>
              Pit window ({strategy.pitWindow.fromCompound} to{' '}
              {strategy.pitWindow.toCompound}): L{strategy.pitWindow.windowStart}–L
              {strategy.pitWindow.windowEnd} (best L{strategy.pitWindow.bestLap})
            </span>
          ) : (
            <span>Circuit pit loss: {strategy.circuit.pitLoss.toFixed(1)}s</span>
          )}
          <span>
            SC {Math.round(strategy.circuit.scProb * 100)}% · Undercut payback{' '}
            {strategy.undercutPaybackLaps !== null
              ? `~${Math.round(strategy.undercutPaybackLaps)}L`
              : 'pace-limited'}
          </span>
        </div>
      )}
    </section>
  );
}
