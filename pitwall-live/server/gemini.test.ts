import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStrategistSystemPrompt,
  resolveGeminiAskConfig,
} from './gemini';

test('resolveGeminiAskConfig names GEMINI_API_KEY when key is unset', () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;
  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;

    const result = resolveGeminiAskConfig();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.missingEnv, 'GEMINI_API_KEY');
      assert.match(result.error, /GEMINI_API_KEY/);
    }
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
    if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
    else delete process.env.GEMINI_MODEL;
  }
});

test('resolveGeminiAskConfig names GEMINI_MODEL when key is set but model is unset', () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;
  try {
    process.env.GEMINI_API_KEY = 'test-only-placeholder-value';
    delete process.env.GEMINI_MODEL;

    const result = resolveGeminiAskConfig();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.missingEnv, 'GEMINI_MODEL');
      assert.match(result.error, /GEMINI_MODEL/);
    }
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    else delete process.env.GEMINI_API_KEY;
    if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
    else delete process.env.GEMINI_MODEL;
  }
});

test('buildStrategistSystemPrompt enforces completed-race flag and 150-word cap', () => {
  const completedPrompt = buildStrategistSystemPrompt(true);
  assert.match(completedPrompt, /COMPLETED/);
  assert.match(completedPrompt, /150 words/);
  assert.match(completedPrompt, /ONLY/);

  const livePrompt = buildStrategistSystemPrompt(false);
  assert.match(livePrompt, /LIVE session/);
  assert.match(livePrompt, /150 words/);
});
