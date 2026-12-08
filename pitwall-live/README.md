# PitWall Live

Live Formula 1 race dashboard plus the PitWall M2 Monte Carlo strategist plus a Gemini text and voice race strategist. It shows live timing and telemetry from OpenF1, ranks pit strategies with the M2 engine, and answers strategy questions in text or by voice.

## Run locally

Prerequisites: Node.js and Bun (the project ships a `bun.lock`).

1. Install dependencies:
   `bun install`
   Plain `npm install` fails with an ERESOLVE error (vite wants a newer esbuild than the project pins). If you do not have Bun, use `npm install --legacy-peer-deps` instead.
2. Copy `.env.example` to `.env.local` and fill in your values.
3. Run the app:
   `npm run dev`

Open http://localhost:3000.

## Environment variables

- `GEMINI_API_KEY`: required. Your Gemini API key, from https://aistudio.google.com/apikey. The text strategist (`/api/ask`) and voice (`/ws/live`) need it. Without it they return a clear error naming the missing variable.
- `GEMINI_MODEL`: required. Model ID for the text strategist, `gemini-4-hydrogen` by default (free tier).
- `GEMINI_LIVE_MODEL`: optional. Model ID for Gemini Live voice, defaults to `gemini-4-live`.
- `APP_URL`: the hosted URL where the app runs, only needed when deployed.

## Costs

- The text strategist uses `gemini-4-hydrogen` by default. It has a free tier ($1.50 per 1M input tokens, $7.50 per 1M output tokens on paid), so no billing is needed to run it.
- The paid alternative is Gemini 4 Neon (`gemini-4-neon`, $3 per 1M input tokens, $15 per 1M output tokens). It needs billing enabled on the Google Cloud project behind your key. An AI Studio PRO badge does not cover API calls.
- Live voice (`gemini-4-live`) costs $0.005/min audio input and $0.018/min audio output.

## Tests

`npm test`

Runs the strategy tests (the M2 port reproduces the PitWall v0.1 Yas Marina call) and the Gemini config tests. No API calls are made.

## Status

Nothing is deployed. This is a local build. Run it on your laptop during a race.
