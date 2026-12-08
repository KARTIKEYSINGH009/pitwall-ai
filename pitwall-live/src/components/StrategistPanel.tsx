import { useState, type FormEvent } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import type { ChatTurn } from '../types/pitwall';
import type { VoiceStatus, VoiceTranscriptEntry } from '../hooks/useLiveVoice';

interface StrategistPanelProps {
  turns: ChatTurn[];
  asking: boolean;
  onAsk: (question: string) => Promise<void>;
  voiceStatus: VoiceStatus;
  isMuted: boolean;
  voiceError: string | null;
  voiceModel: string | null;
  voiceLastSyncedAt: string | null;
  voiceTranscripts: VoiceTranscriptEntry[];
  onConnectVoice: () => void;
  onDisconnectVoice: () => void;
  onToggleMute: () => void;
  onDismissVoiceError: () => void;
}

const QUICK_PROMPTS = [
  'What is the optimal pit window?',
  'Is an undercut a threat right now?',
  'Compare the top two strategies.',
];

export function StrategistPanel({
  turns,
  asking,
  onAsk,
  voiceStatus,
  isMuted,
  voiceError,
  voiceModel,
  voiceLastSyncedAt,
  voiceTranscripts,
  onConnectVoice,
  onDisconnectVoice,
  onToggleMute,
  onDismissVoiceError,
}: StrategistPanelProps) {
  const [input, setInput] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || asking) return;
    setInput('');
    await onAsk(q);
  };

  return (
    <section
      aria-label="Gemini Strategist Q&A and Live Voice"
      className="bg-[#13161C] border border-[#232833] flex flex-col flex-1 min-h-[360px]"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-[#232833] bg-[#101319] flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold tracking-wide text-[#E8ECF1]">
            STRATEGIST RADIO
          </h2>
          <p className="text-[11px] text-[#8B95A5]">
            OpenF1 telemetry + M2 strategy · 150-word cap
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {voiceStatus === 'connected' ? (
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold border cursor-pointer ${
                isMuted
                  ? 'bg-[#D97706] border-[#D97706] text-[#0B0D10]'
                  : 'bg-[#1A1E27] border-[#2A3140] text-[#E8ECF1]'
              }`}
            >
              {isMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
              <span>{isMuted ? 'MUTED' : 'LISTENING'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectVoice}
              disabled={voiceStatus === 'connecting'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono-tabular bg-[#1A1E27] border border-[#2A3140] text-[#CBD5E1] hover:bg-[#232833] cursor-pointer"
            >
              <Mic className="w-3 h-3" />
              <span>{voiceStatus === 'connecting' ? 'CONNECTING' : 'START VOICE'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Voice Session Strip */}
      {voiceStatus === 'connected' && (
        <div className="px-4 py-2.5 border-b border-[#232833] bg-[#171C26] text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-tabular text-[#E8ECF1]">
              Voice connected ({voiceModel ?? 'gemini-4-live'}) ·{' '}
              {isMuted ? 'Microphone muted' : 'Continuous listening active'}
            </span>
            <div className="flex items-center gap-2">
              {voiceLastSyncedAt && (
                <span className="font-mono-tabular text-[11px] text-[#8B95A5]">
                  Context synced {voiceLastSyncedAt}
                </span>
              )}
              <button
                type="button"
                onClick={onDisconnectVoice}
                className="text-[11px] font-mono-tabular text-[#F87171] hover:underline cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          </div>

          {voiceTranscripts.length > 0 && (
            <div className="border-t border-[#232833] pt-2 max-h-24 overflow-y-auto space-y-1 text-[11px]">
              {voiceTranscripts.map((entry) => (
                <p key={entry.id} className="leading-snug">
                  <span className="font-mono-tabular font-semibold text-[#8B95A5] mr-1.5">
                    {entry.speaker === 'you' ? 'YOU:' : 'WALL:'}
                  </span>
                  <span className="text-[#E8ECF1]">{entry.text}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Voice Error Banner */}
      {voiceError && (
        <div className="px-4 py-2.5 border-b border-[#3F1D24] bg-[#1A1214] text-xs flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-[#FCA5A5]">Voice Strategist Error</p>
            <p className="text-[#E8ECF1] mt-0.5">{voiceError}</p>
          </div>
          <button
            type="button"
            onClick={onDismissVoiceError}
            className="text-[11px] font-mono-tabular text-[#8B95A5] hover:text-[#E8ECF1] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[190px] max-h-[340px]">
        {turns.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs text-[#8B95A5] leading-relaxed">
              Ask about pit windows, tyre degradation, undercut threats, or top-3
              Monte Carlo trade-offs. Answers are capped at 150 words and cite only
              the current race state and simulation output.
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={asking}
                  onClick={() => void onAsk(prompt)}
                  className="px-2.5 py-1.5 text-xs bg-[#1A1E27] border border-[#2A3140] text-[#CBD5E1] hover:bg-[#232833] hover:text-[#E8ECF1] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => {
            if (turn.role === 'user') {
              return (
                <div
                  key={turn.id}
                  className="bg-[#1A1E27] border border-[#2A3140] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8B95A5] mb-1">
                    <span>PIT WALL QUERY</span>
                    <span>{turn.timestamp}</span>
                  </div>
                  <p className="text-[#E8ECF1]">{turn.text}</p>
                </div>
              );
            }

            if (turn.role === 'error') {
              return (
                <div
                  key={turn.id}
                  role="alert"
                  className="bg-[#1A1214] border border-[#5B212A] px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#FCA5A5] mb-1">
                    <span>STRATEGIST ERROR</span>
                    <span>{turn.timestamp}</span>
                  </div>
                  <p className="text-[#E8ECF1] leading-relaxed">{turn.text}</p>
                </div>
              );
            }

            return (
              <div
                key={turn.id}
                className="bg-[#101319] border border-[#232833] px-3 py-2.5 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#8B95A5]">
                  <span className="text-[#E8ECF1] font-semibold">
                    CONFIDENCE: {turn.confidence?.toUpperCase() ?? 'MEDIUM'}
                  </span>
                  <span>
                    {turn.completedRaceFlag ? 'COMPLETED RACE DATA · ' : 'LIVE DATA · '}
                    {turn.wordCount ?? 0} words
                    {turn.model ? ` · ${turn.model}` : ''}
                  </span>
                </div>
                <p className="text-[#E8ECF1] leading-relaxed">{turn.text}</p>
              </div>
            );
          })
        )}

        {asking && (
          <div className="bg-[#101319] border border-[#232833] px-3 py-2 text-xs font-mono-tabular text-[#8B95A5]">
            Querying Gemini strategist...
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[#232833] bg-[#101319] flex items-center gap-2"
      >
        <label htmlFor="strategist-question" className="sr-only">
          Ask the race strategist
        </label>
        <input
          id="strategist-question"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask strategy question (e.g., Should we box now or extend?)"
          disabled={asking}
          className="flex-1 bg-[#0B0D10] border border-[#2A3140] px-3 py-2 text-xs text-[#E8ECF1] placeholder-[#6B7280] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#DC2626]"
        />
        <button
          type="submit"
          disabled={asking || !input.trim()}
          aria-label="Send question to strategist"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}
