import { Mic, MicOff, PhoneOff, RefreshCw } from 'lucide-react';
import type { RaceState } from '../types/pitwall';
import type { VoiceStatus } from '../hooks/useLiveVoice';
import { formatUtcClock } from '../utils/raceContext';

interface TopBarProps {
  raceState: RaceState | null;
  loadingRace: boolean;
  onRefresh: () => void;
  voiceStatus: VoiceStatus;
  isMuted: boolean;
  onConnectVoice: () => void;
  onDisconnectVoice: () => void;
  onToggleMute: () => void;
}

export function TopBar({
  raceState,
  loadingRace,
  onRefresh,
  voiceStatus,
  isMuted,
  onConnectVoice,
  onDisconnectVoice,
  onToggleMute,
}: TopBarProps) {
  const isVoiceConnected = voiceStatus === 'connected';
  const isVoiceConnecting = voiceStatus === 'connecting';

  return (
    <header className="w-full bg-[#13161C] border-b border-[#232833] px-4 lg:px-6 py-2.5">
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-4 shrink-0">
          <span className="font-display text-2xl font-bold tracking-tight text-[#E8ECF1] whitespace-nowrap">
            PITWALL LIVE
          </span>

          {raceState ? (
            <div className="flex items-center gap-2.5 text-xs">
              {raceState.isLive ? (
                <span className="inline-flex items-center gap-1.5 bg-[#DC2626] text-white px-2 py-0.5 font-mono-tabular font-semibold tracking-wider whitespace-nowrap">
                  <span className="w-1.5 h-1.5 bg-white inline-block" aria-hidden="true" />
                  LIVE
                </span>
              ) : (
                <span className="inline-flex items-center bg-[#1A1E27] border border-[#2E3544] text-[#CBD5E1] px-2 py-0.5 font-mono-tabular font-medium tracking-wide whitespace-nowrap">
                  COMPLETED SESSION
                </span>
              )}
            </div>
          ) : (
            <span className="text-xs font-mono-tabular text-[#8B95A5] whitespace-nowrap">
              {loadingRace ? 'LOADING TELEMETRY' : 'NO TELEMETRY'}
            </span>
          )}
        </div>

        {/* Zone 2: Session Context & Lap */}
        <div className="hidden md:flex items-center gap-4 text-sm text-[#CBD5E1] min-w-0">
          {raceState ? (
            <>
              <span className="font-semibold text-[#E8ECF1] truncate">
                {raceState.session.year} {raceState.session.countryName}{' '}
                {raceState.session.sessionName}
              </span>
              <span className="text-[#4B5563]" aria-hidden="true">
                /
              </span>
              <span className="text-[#8B95A5] truncate">
                {raceState.session.circuitShortName}
              </span>
              <span className="text-[#4B5563]" aria-hidden="true">
                /
              </span>
              <span className="font-mono-tabular text-[#E8ECF1] whitespace-nowrap">
                Lap {raceState.lap.current ?? '—'}
                {raceState.lap.total ? ` / ${raceState.lap.total}` : ''}
              </span>
              <span className="text-[#4B5563]" aria-hidden="true">
                /
              </span>
              <span className="font-mono-tabular text-xs text-[#8B95A5] whitespace-nowrap">
                Updated {formatUtcClock(raceState.fetchedAt)}
              </span>
            </>
          ) : (
            <span className="text-xs text-[#8B95A5]">
              Connecting to OpenF1 live timing...
            </span>
          )}
        </div>

        {/* Zone 3: Refresh & Voice Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loadingRace}
            aria-label="Refresh race telemetry"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A1E27] border border-[#2A3140] text-[#E8ECF1] hover:bg-[#232833] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRace ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {isVoiceConnected ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute voice strategist' : 'Mute voice strategist'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isMuted
                    ? 'bg-[#D97706] border-[#D97706] text-[#0B0D10]'
                    : 'bg-[#1A1E27] border-[#2A3140] text-[#E8ECF1] hover:bg-[#232833]'
                }`}
              >
                {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button
                type="button"
                onClick={onDisconnectVoice}
                aria-label="Disconnect voice strategist"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#DC2626] border border-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End Voice</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectVoice}
              disabled={isVoiceConnecting}
              aria-label="Connect voice strategist"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#DC2626] border border-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{isVoiceConnecting ? 'Connecting...' : 'Voice Strategist'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
