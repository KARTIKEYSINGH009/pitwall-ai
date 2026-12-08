import type { Server as HttpServer } from 'http';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { getGeminiApiKey } from './gemini';

const DEFAULT_LIVE_MODEL = 'gemini-4-live';
const VALID_LIVE_MODEL_RE = /^(models\/)?gemini-[a-z0-9._-]+$/i;

let cachedLiveAi: GoogleGenAI | null = null;
let cachedLiveKey: string | null = null;

function resolveLiveModel(): string {
  const raw = process.env.GEMINI_LIVE_MODEL?.trim();
  if (raw && VALID_LIVE_MODEL_RE.test(raw)) {
    return raw.replace(/^models\//i, '');
  }
  return DEFAULT_LIVE_MODEL;
}

function getLiveAiClient(): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  if (!cachedLiveAi || cachedLiveKey !== key) {
    cachedLiveKey = key;
    cachedLiveAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAi;
}

function buildVoiceSystemInstruction(contextSummary: string): string {
  return [
    'You are PitWall Live, a Formula 1 race engineer speaking over team radio.',
    'Answer concisely in spoken sentences (under 40 seconds) grounded strictly in the provided race state and PitWall M2 Monte Carlo strategy context below.',
    'Never invent telemetry, lap times, gaps, or tyre data that are not in the context.',
    'If the context states the session is COMPLETED (not live), mention that clearly when answering race-status questions.',
    'State your confidence level (High, Medium, or Low) briefly at the end of strategic recommendations.',
    '',
    'CURRENT RACE STATE & M2 STRATEGY CONTEXT:',
    contextSummary || 'No race state loaded yet.',
  ].join('\n');
}

interface ClientVoiceMessage {
  type: 'init' | 'audio' | 'context' | 'text';
  data?: string;
  contextSummary?: string;
  text?: string;
}

export function attachLiveVoiceServer(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url ?? '').split('?')[0];
    if (urlPath !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    const liveAi = getLiveAiClient();
    if (!liveAi) {
      safeSend(clientWs, {
        type: 'error',
        error:
          'Missing GEMINI_API_KEY environment variable. Set GEMINI_API_KEY on the server to use Gemini Live voice.',
      });
      clientWs.close(1008, 'Missing GEMINI_API_KEY');
      return;
    }

    const liveModel = resolveLiveModel();
    let sessionPromise: ReturnType<GoogleGenAI['live']['connect']> | null = null;
    let closed = false;
    let readySent = false;

    const connectSession = (initialContext: string) => {
      if (sessionPromise || closed) return;
      sessionPromise = liveAi.live.connect({
        model: liveModel,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Charon' },
            },
          },
          systemInstruction: buildVoiceSystemInstruction(initialContext),
        },
        callbacks: {
          onopen: () => {
            if (!readySent && !closed) {
              readySent = true;
              safeSend(clientWs, { type: 'ready', model: liveModel });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;
            const content = message.serverContent;
            if (content?.interrupted) {
              safeSend(clientWs, { type: 'interrupted' });
            }
            if (content?.inputTranscription?.text) {
              safeSend(clientWs, {
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }
            if (content?.outputTranscription?.text) {
              safeSend(clientWs, {
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend(clientWs, {
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }
            if (content?.turnComplete) {
              safeSend(clientWs, { type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const msg =
              err instanceof Error
                ? err.message
                : 'Gemini Live voice connection encountered an error.';
            safeSend(clientWs, { type: 'error', error: msg });
          },
          onclose: (event?: { code?: number; reason?: string }) => {
            if (!closed) {
              const code = event?.code;
              const reason = event?.reason?.trim();
              if (code && code !== 1000 && code !== 1001) {
                safeSend(clientWs, {
                  type: 'error',
                  error: reason
                    ? `Gemini Live closed (${code}): ${reason}`
                    : `Gemini Live session closed unexpectedly (code ${code}). Check GEMINI_API_KEY in Settings > Secrets.`,
                });
              } else {
                safeSend(clientWs, { type: 'closed' });
              }
              clientWs.close();
            }
          },
        },
      });

      sessionPromise.catch((err: unknown) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to open Gemini Live voice session.';
        safeSend(clientWs, { type: 'error', error: msg });
        clientWs.close();
      });
    };

    clientWs.on('message', (raw) => {
      let msg: ClientVoiceMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientVoiceMessage;
      } catch {
        return;
      }

      if (msg.type === 'init') {
        connectSession(msg.contextSummary ?? '');
        return;
      }

      if (!sessionPromise) {
        connectSession(msg.contextSummary ?? '');
      }

      if (msg.type === 'audio' && typeof msg.data === 'string' && sessionPromise) {
        sessionPromise
          .then((session) => {
            if (!closed) {
              session.sendRealtimeInput({
                audio: {
                  data: msg.data!,
                  mimeType: 'audio/pcm;rate=16000',
                },
              });
            }
          })
          .catch(() => {});
      } else if (
        msg.type === 'context' &&
        typeof msg.contextSummary === 'string' &&
        sessionPromise
      ) {
        sessionPromise
          .then((session) => {
            if (!closed && typeof session.sendContextUpdate === 'function') {
              session.sendContextUpdate({
                systemInstruction: buildVoiceSystemInstruction(msg.contextSummary!),
              });
              safeSend(clientWs, { type: 'contextSynced' });
            }
          })
          .catch(() => {});
      } else if (msg.type === 'text' && typeof msg.text === 'string' && sessionPromise) {
        sessionPromise
          .then((session) => {
            if (!closed) {
              session.sendRealtimeInput({ text: msg.text! });
            }
          })
          .catch(() => {});
      }
    });

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (sessionPromise) {
        sessionPromise
          .then((session) => {
            try {
              session.close();
            } catch {
              // ignore teardown errors
            }
          })
          .catch(() => {});
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}
