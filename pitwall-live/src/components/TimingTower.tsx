import { useState } from 'react';
import type { RaceState } from '../types/pitwall';
import { formatLapTime, formatUtcClock, getTyreVisual } from '../utils/raceContext';

interface TimingTowerProps {
  raceState: RaceState | null;
  loading: boolean;
  error: string | null;
  selectedDriverNumber: number | null;
  onSelectDriver: (driverNumber: number) => void;
  onRetry: () => void;
}

type SecondaryTab = 'pits' | 'control';

export function TimingTower({
  raceState,
  loading,
  error,
  selectedDriverNumber,
  onSelectDriver,
  onRetry,
}: TimingTowerProps) {
  const [secondaryTab, setSecondaryTab] = useState<SecondaryTab>('pits');

  return (
    <section
      aria-label="Race Timing and Telemetry"
      className="flex flex-col bg-[#13161C] border border-[#232833] min-w-0"
    >
      {/* Panel Header */}
      <div className="px-4 py-2.5 border-b border-[#232833] flex items-center justify-between gap-3 bg-[#101319]">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-lg font-bold tracking-wide text-[#E8ECF1] whitespace-nowrap">
            RACE TELEMETRY
          </h1>
          {raceState && (
            <span className="text-xs font-mono-tabular text-[#8B95A5] whitespace-nowrap">
              {raceState.drivers.length} cars
            </span>
          )}
        </div>
        <span className="text-xs font-mono-tabular text-[#8B95A5] whitespace-nowrap shrink-0">
          Auto-refresh 15s
        </span>
      </div>

      {/* Plain-language Live / Completed Status Strip (never truncated) */}
      {raceState && (
        <div className="px-4 py-2 border-b border-[#232833] bg-[#0E1117] flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-[#CBD5E1] leading-snug">{raceState.statusMessage}</p>
          <span className="md:hidden font-mono-tabular text-[#E8ECF1] whitespace-nowrap">
            Lap {raceState.lap.current ?? '—'}
            {raceState.lap.total ? ` / ${raceState.lap.total}` : ''}
          </span>
        </div>
      )}

      {/* Error banner (no fake telemetry) */}
      {error && !raceState && (
        <div className="p-6 text-sm text-[#F87171] bg-[#1A1214] border-b border-[#3F1D24] flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-[#FCA5A5]">OpenF1 Telemetry Error</p>
            <p className="text-xs text-[#E8ECF1] mt-1">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 text-xs font-medium bg-[#232833] text-[#E8ECF1] border border-[#333B4A] hover:bg-[#2E3544] cursor-pointer"
          >
            Retry OpenF1
          </button>
        </div>
      )}

      {/* Positions Timing Tower */}
      <div className="overflow-x-auto lg:max-h-[505px] lg:overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#101319]">
            <tr className="border-b border-[#232833] text-[11px] font-mono-tabular text-[#8B95A5]">
              <th className="py-2 pl-4 pr-2 font-medium w-10">POS</th>
              <th className="py-2 px-2 font-medium">DRIVER</th>
              <th className="py-2 px-2 font-medium text-right">GAP</th>
              <th className="py-2 px-2 font-medium text-right hidden sm:table-cell">INT</th>
              <th className="py-2 px-2 font-medium">TYRE</th>
              <th className="py-2 px-2 font-medium text-right">AGE</th>
              <th className="py-2 px-2 font-medium text-right hidden sm:table-cell">STOPS</th>
              <th className="py-2 pl-2 pr-4 font-medium text-right hidden md:table-cell">LAST LAP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1D222C] text-xs">
            {loading && !raceState
              ? Array.from({ length: 12 }).map((_, idx) => (
                  <tr key={idx} className="h-9">
                    <td className="py-2 pl-4 pr-2" colSpan={8}>
                      <div className="h-4 bg-[#1A1E27] w-full" />
                    </td>
                  </tr>
                ))
              : (raceState?.drivers ?? []).map((driver) => {
                  const isSelected = driver.driverNumber === selectedDriverNumber;
                  const tyre = getTyreVisual(driver.compound);
                  return (
                    <tr
                      key={driver.driverNumber}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-[#1D2330]'
                          : 'hover:bg-[#171B23]'
                      }`}
                    >
                      <td className="py-2 pl-4 pr-2 font-mono-tabular font-semibold text-[#E8ECF1]">
                        {driver.position < 99 ? driver.position : '—'}
                      </td>
                      <td className="py-1.5 px-2">
                        <button
                          type="button"
                          onClick={() => onSelectDriver(driver.driverNumber)}
                          aria-pressed={isSelected}
                          aria-label={`Select ${driver.fullName} for strategy analysis`}
                          className="w-full flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#DC2626]"
                        >
                          <span
                            className="w-1 h-5 shrink-0 inline-block"
                            style={{ backgroundColor: driver.teamColour }}
                            aria-hidden="true"
                          />
                          <span className="font-mono-tabular font-semibold text-[#E8ECF1] w-9">
                            {driver.acronym}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#8B95A5] w-6">
                            #{driver.driverNumber}
                          </span>
                          <span className="text-[#8B95A5] truncate hidden sm:inline max-w-[140px]">
                            {driver.teamName}
                          </span>
                          {isSelected && (
                            <span className="ml-auto text-[10px] font-mono-tabular font-semibold text-[#F87171] whitespace-nowrap">
                              FOCUS
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-right text-[#E8ECF1] whitespace-nowrap">
                        {driver.gapToLeader}
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-right text-[#8B95A5] whitespace-nowrap hidden sm:table-cell">
                        {driver.interval}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center justify-center w-5 h-5 text-[11px] font-mono-tabular font-bold ${tyre.swatchClass}`}
                            aria-hidden="true"
                          >
                            {tyre.short}
                          </span>
                          <span className={`font-mono-tabular text-[11px] ${tyre.textClass}`}>
                            {tyre.label}
                          </span>
                        </span>
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-right text-[#CBD5E1] whitespace-nowrap">
                        {driver.stintAge !== null ? `${driver.stintAge}L` : '—'}
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-right text-[#CBD5E1] hidden sm:table-cell">
                        {driver.pitStops}
                      </td>
                      <td className="py-2 pl-2 pr-4 font-mono-tabular text-right text-[#CBD5E1] whitespace-nowrap hidden md:table-cell">
                        {formatLapTime(driver.lastLapDuration)}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>

      {/* Secondary Feed: Pit Stops & Race Control */}
      <div className="border-t border-[#232833] bg-[#101319]">
        <div className="flex items-center justify-between px-4 border-b border-[#232833]">
          <div className="flex items-center gap-1" role="tablist" aria-label="Telemetry Logs">
            <button
              type="button"
              role="tab"
              aria-selected={secondaryTab === 'pits'}
              onClick={() => setSecondaryTab('pits')}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                secondaryTab === 'pits'
                  ? 'border-[#DC2626] text-[#E8ECF1]'
                  : 'border-transparent text-[#8B95A5] hover:text-[#CBD5E1]'
              }`}
            >
              Pit Stops ({raceState?.pitStops.length ?? 0})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={secondaryTab === 'control'}
              onClick={() => setSecondaryTab('control')}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                secondaryTab === 'control'
                  ? 'border-[#DC2626] text-[#E8ECF1]'
                  : 'border-transparent text-[#8B95A5] hover:text-[#CBD5E1]'
              }`}
            >
              Race Control ({raceState?.raceControl.length ?? 0})
            </button>
          </div>
          {error && raceState && (
            <span className="text-[11px] text-[#F87171] truncate max-w-[260px]">
              Refresh warning: {error}
            </span>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto bg-[#13161C]">
          {secondaryTab === 'pits' ? (
            raceState && raceState.pitStops.length > 0 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#1D222C] text-[11px] font-mono-tabular text-[#8B95A5]">
                    <th className="py-1.5 pl-4 pr-2 font-medium">LAP</th>
                    <th className="py-1.5 px-2 font-medium">DRIVER</th>
                    <th className="py-1.5 px-2 font-medium">FITTED</th>
                    <th className="py-1.5 px-2 font-medium text-right">LANE</th>
                    <th className="py-1.5 pl-2 pr-4 font-medium text-right">STOP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D222C]">
                  {raceState.pitStops.slice(0, 20).map((pit, idx) => {
                    const fitted = getTyreVisual(pit.compoundAfter);
                    return (
                      <tr key={`${pit.driverNumber}-${pit.lapNumber}-${idx}`}>
                        <td className="py-1.5 pl-4 pr-2 font-mono-tabular text-[#CBD5E1]">
                          L{pit.lapNumber}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular font-semibold text-[#E8ECF1]">
                          {pit.acronym}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular">
                          <span className={fitted.textClass}>{fitted.label}</span>
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular text-right text-[#CBD5E1]">
                          {pit.pitDuration !== null ? `${pit.pitDuration.toFixed(1)}s` : '—'}
                        </td>
                        <td className="py-1.5 pl-2 pr-4 font-mono-tabular text-right text-[#8B95A5]">
                          {pit.stopDuration !== null ? `${pit.stopDuration.toFixed(1)}s` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="p-4 text-xs text-[#8B95A5]">
                No pit stops recorded in this session yet.
              </p>
            )
          ) : raceState && raceState.raceControl.length > 0 ? (
            <ul className="divide-y divide-[#1D222C] text-xs">
              {raceState.raceControl.map((rc, idx) => (
                <li
                  key={`${rc.date}-${idx}`}
                  className="px-4 py-2 flex items-start gap-3"
                >
                  <span className="font-mono-tabular text-[#8B95A5] shrink-0 w-10">
                    {rc.lapNumber !== null ? `L${rc.lapNumber}` : '—'}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#CBD5E1] shrink-0 w-20">
                    {rc.flag ?? rc.category}
                  </span>
                  <span className="text-[#E8ECF1] flex-1 leading-snug">
                    {rc.message}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#6B7280] shrink-0 hidden sm:inline">
                    {formatUtcClock(rc.date)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-xs text-[#8B95A5]">
              No race control messages available for this session.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
