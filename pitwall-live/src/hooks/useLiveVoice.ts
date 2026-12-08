import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface VoiceTranscriptEntry {
  id: string;
  speaker: 'you' | 'strategist';
  text: string;
  timestamp: string;
}

const TARGET_INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === TARGET_INPUT_SAMPLE_RATE || sourceRate <= 0) {
    return input;
  }
  const ratio = sourceRate / TARGET_INPUT_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
  }
  return result;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function useLiveVoice(contextSummary: string) {
  const [status, setStatus] = useState<VoiceStatus>('disconnected');
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveModel, setLiveModel] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(false);
  const isReadyRef = useRef<boolean>(false);
  const contextRef = useRef<string>(contextSummary);
  const lastSentContextRef = useRef<string>('');

  contextRef.current = contextSummary;

  const stopQueuedPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const cleanupAudio = useCallback(() => {
    isReadyRef.current = false;
    stopQueuedPlayback();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (silentGainRef.current) {
      try {
        silentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      silentGainRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
  }, [stopQueuedPlayback]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
    cleanupAudio();
    setStatus('disconnected');
    setIsMuted(false);
    isMutedRef.current = false;
  }, [cleanupAudio]);

  const playPcm24kChunk = useCallback((base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = base64Pcm16ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startTime = Math.max(now + 0.01, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  }, []);

  const appendTranscript = useCallback((speaker: 'you' | 'strategist', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
        };
        return updated.slice(-12);
      }
      return [
        ...prev.slice(-11),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          speaker,
          text: clean,
          timestamp: new Date().toISOString().slice(11, 19),
        },
      ];
    });
  }, []);

  const connect = useCallback(async () => {
    if (status === 'connecting' || status === 'connected') return;
    setError(null);
    setStatus('connecting');
    setIsMuted(false);
    isMutedRef.current = false;
    isReadyRef.current = false;

    // Initialize and resume AudioContexts synchronously inside the user click gesture
    // so browser autoplay policies allow 24kHz audio playback and 16kHz mic capture.
    let inputCtx: AudioContext;
    let outputCtx: AudioContext;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Microphone access is unavailable in this browser context. Allow microphone permissions and try again.',
        );
      }
      inputCtx = new AudioContext({ sampleRate: TARGET_INPUT_SAMPLE_RATE });
      outputCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      await Promise.all([
        inputCtx.state === 'suspended' ? inputCtx.resume() : Promise.resolve(),
        outputCtx.state === 'suspended' ? outputCtx.resume() : Promise.resolve(),
      ]);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      processorRef.current = processor;
      silentGainRef.current = silentGain;

      processor.onaudioprocess = (event) => {
        if (isMutedRef.current || !isReadyRef.current) return;
        const activeWs = wsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const rawChannel = event.inputBuffer.getChannelData(0);
        const pcm16k = downsampleTo16k(rawChannel, inputCtx.sampleRate);
        const base64 = pcmFloat32ToBase64(pcm16k);
        activeWs.send(JSON.stringify({ type: 'audio', data: base64 }));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
    } catch (micErr) {
      const msg =
        micErr instanceof Error
          ? micErr.message
          : 'Unable to initialize microphone or audio playback.';
      setError(msg);
      setStatus('error');
      cleanupAudio();
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
    wsRef.current = ws;

    ws.onopen = () => {
      const initial = contextRef.current;
      lastSentContextRef.current = initial;
      ws.send(JSON.stringify({ type: 'init', contextSummary: initial }));
    };

    ws.onmessage = (event) => {
      let msg: {
        type?: string;
        error?: string;
        model?: string;
        data?: string;
        text?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'error') {
        setError(msg.error ?? 'Gemini Live voice error.');
        setStatus('error');
        cleanupAudio();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        ws.close();
        return;
      }

      if (msg.type === 'ready') {
        isReadyRef.current = true;
        setLiveModel(msg.model ?? 'gemini-4-live');
        setStatus('connected');
        setLastSyncedAt(new Date().toISOString().slice(11, 19));
        return;
      }

      if (msg.type === 'audio' && msg.data) {
        playPcm24kChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        stopQueuedPlayback();
      } else if (msg.type === 'inputTranscript' && msg.text) {
        appendTranscript('you', msg.text);
      } else if (msg.type === 'outputTranscript' && msg.text) {
        appendTranscript('strategist', msg.text);
      } else if (msg.type === 'contextSynced') {
        setLastSyncedAt(new Date().toISOString().slice(11, 19));
      } else if (msg.type === 'closed') {
        cleanupAudio();
        setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
      }
    };

    ws.onerror = () => {
      setError('Unable to reach /ws/live voice bridge on the server.');
      setStatus('error');
      cleanupAudio();
    };

    ws.onclose = () => {
      cleanupAudio();
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      setStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
    };
  }, [
    appendTranscript,
    cleanupAudio,
    playPcm24kChunk,
    status,
    stopQueuedPlayback,
  ]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      return next;
    });
  }, []);

  // Push updated race-state + strategy summary automatically while connected
  useEffect(() => {
    if (status !== 'connected') return;
    if (!contextSummary || contextSummary === lastSentContextRef.current) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      lastSentContextRef.current = contextSummary;
      ws.send(JSON.stringify({ type: 'context', contextSummary }));
    }
  }, [contextSummary, status]);

  // Ensure teardown on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupAudio();
    };
  }, [cleanupAudio]);

  return {
    status,
    isMuted,
    error,
    liveModel,
    lastSyncedAt,
    transcripts,
    connect,
    disconnect,
    toggleMute,
    clearError: () => setError(null),
  };
}
